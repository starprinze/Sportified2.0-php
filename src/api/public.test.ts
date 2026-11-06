import { beforeEach, describe, expect, it, vi } from "vitest";

interface Call { table: string; op: string; eq: Record<string, unknown>; ins: Record<string, unknown[]>; payload?: unknown; opts?: unknown; head: boolean; or?: string; ilike?: [string, string]; not: unknown[][] }
const h = vi.hoisted(() => ({
  calls: [] as Call[],
  resolver: (_c: Call): { data?: unknown; error?: unknown; count?: number } => ({ data: [] }),
  rpc: vi.fn(),
  chan: { onArgs: null as null | unknown[], subscribeArg: undefined as unknown, handler: null as null | ((p: unknown) => void), removed: 0, names: [] as string[] },
  publicUrl: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const c: Call = { table, op: "select", eq: {}, ins: {}, head: false, not: [] };
    const b: Record<string, unknown> = {};
    const done = () => { h.calls.push(c); return Promise.resolve(h.resolver(c)); };
    for (const m of ["order", "limit", "neq", "gte", "lt", "gt", "range"]) b[m] = () => b;
    b.select = (_cols?: string, o?: { head?: boolean }) => { c.head = !!o?.head; return b; };
    b.insert = (p: unknown) => { c.op = "insert"; c.payload = p; return b; };
    b.upsert = (p: unknown, o?: unknown) => { c.op = "upsert"; c.payload = p; c.opts = o; return b; };
    b.update = (p: unknown) => { c.op = "update"; c.payload = p; return b; };
    b.delete = () => { c.op = "delete"; return b; };
    b.eq = (k: string, v: unknown) => { c.eq[k] = v; return b; };
    b.in = (k: string, v: unknown[]) => { c.ins[k] = v; return b; };
    b.not = (...a: unknown[]) => { c.not.push(a); return b; };
    b.or = (s: string) => { c.or = s; return b; };
    b.ilike = (k: string, v: string) => { c.ilike = [k, v]; return b; };
    b.maybeSingle = done; b.single = done;
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => done().then(res, rej);
    return b;
  };
  const channel = {
    on: (...a: unknown[]) => { h.chan.onArgs = a; h.chan.handler = a[2] as (p: unknown) => void; return channel; },
    subscribe: (cb?: (s: string) => void) => { h.chan.subscribeArg = cb; return channel; },
  };
  return { supabase: { from, rpc: h.rpc, channel: (name: string) => { h.chan.names.push(name); return channel; }, removeChannel: () => { h.chan.removed++; }, storage: { from: () => ({ getPublicUrl: h.publicUrl }) } } };
});

import { bindingFor, subscribeToChanges, type RealtimeTopic } from "@/api/realtime";
import { countEventTeams, getEvent, listActiveEvents } from "@/api/events";
import { fetchEventMatches, listFixtures, listLiveMatchIds, listPublicMatches } from "@/api/matches";
import { clearPrediction, countPredictionsForMatches, fetchEventLeaderboard, getMyPrediction, savePrediction } from "@/api/predictions";
import { addCommentary, addReaction, deleteCommentary, listReactions } from "@/api/engagement";
import { listRecentNotifications, markNotificationRead, markNotificationsRead } from "@/api/notifications";
import { countEventMedia, galleryThumbnailUrl } from "@/api/media";
import { fetchTeamProfile } from "@/api/teams";
import { fetchHomeData } from "@/api/home";
import { canManageEvent } from "@/api/access";

const last = () => h.calls[h.calls.length - 1];
beforeEach(() => {
  h.calls = []; h.resolver = () => ({ data: [] });
  h.rpc.mockReset(); h.publicUrl.mockReset();
  Object.assign(h.chan, { onArgs: null, subscribeArg: undefined, handler: null, removed: 0, names: [] });
});

describe("realtime", () => {
  it("subscribes with the exact change config and hands plain rows to the handler", () => {
    const seen: unknown[] = [];
    subscribeToChanges({ kind: "matches", eventId: "7", only: "UPDATE" }, (c) => seen.push(c));
    expect(h.chan.onArgs?.slice(0, 2)).toEqual(["postgres_changes", { event: "UPDATE", schema: "public", table: "matches", filter: "event_id=eq.7" }]);
    h.chan.handler!({ eventType: "UPDATE", new: { id: "m1" }, old: { id: "m1" } });
    h.chan.handler!({ eventType: "DELETE", old: { id: "m2" } });
    expect(seen).toEqual([{ type: "UPDATE", row: { id: "m1" }, old: { id: "m1" } }, { type: "DELETE", row: undefined, old: { id: "m2" } }]);
  });
  it("omits the filter when none is given and defaults to every event", () => {
    subscribeToChanges({ kind: "notifications" }, () => undefined);
    expect(h.chan.onArgs?.[1]).toEqual({ event: "*", schema: "public", table: "notifications" });
    expect(h.chan.subscribeArg).toBeUndefined();
  });
  it("maps every topic to the table, filter and change type it needs", () => {
    const cases: Array<[RealtimeTopic, unknown]> = [
      [{ kind: "matches" }, { table: "matches", event: "*" }],
      [{ kind: "matches", eventId: "e1" }, { table: "matches", event: "*", filter: "event_id=eq.e1" }],
      [{ kind: "matches", only: "UPDATE" }, { table: "matches", event: "UPDATE" }],
      [{ kind: "notifications" }, { table: "notifications", event: "*" }],
      [{ kind: "event-photos", eventId: "e1" }, { table: "event_photos", event: "*", filter: "event_id=eq.e1" }],
      [{ kind: "live-streams", eventId: "e1" }, { table: "live_streams", event: "*", filter: "event_id=eq.e1" }],
      [{ kind: "match-events", matchId: "m1" }, { table: "match_events", event: "*", filter: "match_id=eq.m1" }],
      [{ kind: "match-reactions", matchId: "m1" }, { table: "match_reactions", event: "*", filter: "match_id=eq.m1" }],
    ];
    for (const [topic, expected] of cases) expect(bindingFor(topic)).toEqual(expected);
  });
  it("never reuses a channel name, so two subscriptions to the same topic stay independent", () => {
    subscribeToChanges({ kind: "matches", eventId: "e1" }, () => undefined);
    subscribeToChanges({ kind: "matches", eventId: "e1" }, () => undefined);
    expect(h.chan.names).toHaveLength(2);
    expect(new Set(h.chan.names).size).toBe(2);
  });
  it("reports connection status and removes the channel on unsubscribe", () => {
    const status: boolean[] = [];
    const off = subscribeToChanges({ kind: "matches", onStatus: (s) => status.push(s) }, () => undefined);
    (h.chan.subscribeArg as (s: string) => void)("SUBSCRIBED");
    (h.chan.subscribeArg as (s: string) => void)("CHANNEL_ERROR");
    expect(status).toEqual([true, false]);
    off();
    expect(h.chan.removed).toBe(1);
  });
});

describe("events and matches", () => {
  it("lists non-archived events and throws ApiError messages on failure", async () => {
    h.resolver = () => ({ data: [{ id: "e1" }] });
    expect(await listActiveEvents()).toEqual([{ id: "e1" }]);
    h.resolver = () => ({ error: { message: "offline" } });
    await expect(listActiveEvents()).rejects.toThrow("offline");
  });
  it("getEvent returns null for a missing event and counts teams", async () => {
    h.resolver = () => ({ data: null });
    expect(await getEvent("nope")).toBeNull();
    h.resolver = () => ({ data: null, count: 12 });
    expect(await countEventTeams("e1")).toBe(12);
    expect(last().eq).toEqual({ event_id: "e1" });
  });
  it("match lists apply their limits and filters", async () => {
    await listPublicMatches(); expect(last().ins.status).toEqual(["live", "pending", "completed"]);
    await listFixtures(); expect(last().table).toBe("matches");
    await fetchEventMatches("e9"); expect(last().eq).toEqual({ event_id: "e9" });
    h.resolver = () => ({ data: [{ id: "a" }, { id: "b" }] });
    expect(await listLiveMatchIds()).toEqual(["a", "b"]);
    expect(last().eq).toEqual({ status: "live" });
  });
});

describe("predictions", () => {
  it("reads, saves (upsert on user+match) and clears a pick", async () => {
    h.resolver = () => ({ data: { prediction: "draw" } });
    expect(await getMyPrediction("m1", "u1")).toBe("draw");
    h.resolver = () => ({ data: null });
    expect(await getMyPrediction("m1", "u1")).toBeNull();
    await savePrediction("m1", "u1", "team_a");
    expect(last()).toMatchObject({ op: "upsert", payload: { user_id: "u1", match_id: "m1", prediction: "team_a" }, opts: { onConflict: "user_id,match_id" } });
    await clearPrediction("m1", "u1");
    expect(last()).toMatchObject({ op: "delete", eq: { user_id: "u1", match_id: "m1" } });
  });
  it("surfaces the server's rejection (deadline passed) with its message", async () => {
    h.resolver = () => ({ error: { message: "new row violates row-level security policy" } });
    await expect(savePrediction("m1", "u1", "draw")).rejects.toThrow(/row-level security/);
  });
  it("does not query when there are no matches to count", async () => {
    expect(await countPredictionsForMatches([])).toBe(0);
    expect(h.calls).toHaveLength(0);
    h.resolver = () => ({ data: null, count: 7 });
    expect(await countPredictionsForMatches(["m1"])).toBe(7);
  });
  it("leaderboard is scoped to the event", async () => {
    await fetchEventLeaderboard("e1");
    expect(last()).toMatchObject({ table: "event_leaderboard", eq: { event_id: "e1" } });
  });
});

describe("engagement and notifications", () => {
  it("reactions and commentary read and write the right rows", async () => {
    h.resolver = () => ({ data: [{ emoji: "🔥", client_id: "c" }] });
    expect(await listReactions("m1")).toHaveLength(1);
    await addReaction("m1", "🔥", "c");
    expect(last()).toMatchObject({ op: "insert", payload: { match_id: "m1", emoji: "🔥", client_id: "c" } });
    await addCommentary({ matchId: "m1", body: "Goal!", minute: 12, eventType: "goal" });
    expect(last().payload).toEqual({ match_id: "m1", body: "Goal!", minute: 12, event_type: "goal" });
    await deleteCommentary("x"); expect(last()).toMatchObject({ op: "delete", eq: { id: "x" } });
  });
  it("marks notifications read, skipping the call for an empty list", async () => {
    await markNotificationsRead([]); expect(h.calls).toHaveLength(0);
    await markNotificationsRead(["a", "b"]);
    expect(last()).toMatchObject({ op: "update", ins: { id: ["a", "b"] } });
    expect((last().payload as { read_at: string }).read_at).toMatch(/^\d{4}-/);
    await markNotificationRead("a"); expect(last().eq).toEqual({ id: "a" });
    await listRecentNotifications(5); expect(last().table).toBe("notifications");
  });
});

describe("media", () => {
  it("counts media and builds square thumbnails with a fallback", async () => {
    h.resolver = () => ({ data: null, count: 4 });
    expect(await countEventMedia("e1")).toBe(4);
    expect(galleryThumbnailUrl(null, "fallback.png")).toBe("fallback.png");
    h.publicUrl.mockReturnValue({ data: { publicUrl: "https://cdn/x.jpg" } });
    expect(galleryThumbnailUrl("p/x.jpg", "fallback.png")).toBe("https://cdn/x.jpg");
    expect(h.publicUrl).toHaveBeenCalledWith("p/x.jpg", { transform: { width: 400, height: 400, resize: "cover" } });
  });
});

describe("team profile", () => {
  it("is null when the team does not exist", async () => {
    h.resolver = () => ({ data: null });
    expect(await fetchTeamProfile("t0")).toBeNull();
  });
  it("gathers the same-name teams, their completed matches, events and opponents", async () => {
    h.rpc.mockResolvedValue({ data: true });
    h.resolver = (c) => {
      if (c.table === "teams" && c.eq.id === "t1") return { data: { id: "t1", name: "Lions", event_id: "e1" } };
      if (c.table === "teams" && c.ilike) return { data: [{ id: "t1", name: "Lions" }, { id: "t2", name: "Lions" }] };
      if (c.table === "teams" && c.ins.id) return { data: [{ id: "t9", name: "Hawks" }] };
      if (c.table === "events" && c.eq.id === "e1") return { data: { id: "e1", name: "Cup" } };
      if (c.table === "events" && c.ins.id) return { data: [{ id: "e1", name: "Cup" }] };
      if (c.table === "matches") return { data: [{ id: "m1", event_id: "e1", team_a_id: "t1", team_b_id: "t9" }] };
      return { data: [] };
    };
    const p = await fetchTeamProfile("t1");
    expect(p?.canManage).toBe(true);
    expect(p?.sameNameTeams.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(Object.keys(p!.teamsById).sort()).toEqual(["t1", "t2", "t9"]);
    expect(p?.history).toHaveLength(1);
    expect(p?.eventsById.e1).toMatchObject({ name: "Cup" });
    const matchCall = h.calls.find((c) => c.table === "matches")!;
    expect(matchCall.or).toBe("team_a_id.eq.t1,team_b_id.eq.t1,team_a_id.eq.t2,team_b_id.eq.t2");
    expect(matchCall.eq).toEqual({ status: "completed" });
  });
});

describe("home feed and access helper", () => {
  it("returns every section, and a failed section is simply empty", async () => {
    h.resolver = (c) => (c.table === "teams" ? { error: { message: "x" } } : { data: [{ id: c.table }] });
    const d = await fetchHomeData();
    expect(d.events).toHaveLength(1);
    expect(d.teams).toEqual([]);
    expect(d.liveMatches).toHaveLength(1);
  });
  it("canManageEvent is a plain boolean from the server decision", async () => {
    h.rpc.mockResolvedValueOnce({ data: true }); expect(await canManageEvent("e1")).toBe(true);
    h.rpc.mockResolvedValueOnce({ data: null }); expect(await canManageEvent("e1")).toBe(false);
  });
});
