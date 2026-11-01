import { beforeEach, describe, expect, it, vi } from "vitest";

// --- minimal chainable Supabase query-builder fake -------------------------
const h = vi.hoisted(() => {
  type Result = { data: unknown; error: unknown };
  const state = {
    tables: [] as string[],
    calls: [] as Array<[string, unknown[]]>,
    queue: [] as Result[],
  };
  const next = (): Result => state.queue.shift() ?? { data: null, error: null };
  const makeBuilder = () => {
    const b: Record<string, unknown> = {};
    for (const m of ["select", "insert", "update", "delete", "eq", "in", "order", "limit"]) {
      b[m] = (...args: unknown[]) => {
        state.calls.push([m, args]);
        return b;
      };
    }
    b.single = () => Promise.resolve(next());
    b.maybeSingle = () => Promise.resolve(next());
    b.then = (res: (v: Result) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve(next()).then(res, rej);
    return b;
  };
  const from = (table: string) => {
    state.tables.push(table);
    return makeBuilder();
  };
  return { state, from };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: h.from } }));

import {
  fetchPublicStreamsForEvent,
  isPubliclyVisible,
  isStreamLive,
  removeStream,
  saveStream,
  StreamError,
  toLiveStream,
  toStreamError,
  type LiveStream,
} from "./liveStreams";

const ID = "dQw4w9WgXcQ";
const row = (over: Partial<Record<string, unknown>> = {}) => ({
  id: "s1",
  match_id: "m1",
  event_id: "e1",
  youtube_video_id: ID,
  youtube_url: `https://www.youtube.com/watch?v=${ID}`,
  status: "scheduled",
  is_enabled: true,
  updated_at: "2026-10-14T10:00:00.123456+00:00",
  ...over,
});
const callsOf = (name: string) => h.state.calls.filter(([n]) => n === name);

beforeEach(() => {
  h.state.tables.length = 0;
  h.state.calls.length = 0;
  h.state.queue.length = 0;
});

describe("saveStream — add", () => {
  it("normalises the URL, stores only validated fields and returns the saved stream", async () => {
    h.state.queue.push({ data: row(), error: null });
    const saved = await saveStream({
      matchId: "m1",
      url: `https://youtu.be/${ID}?si=xyz&t=3`,
      status: "scheduled",
      isEnabled: true,
    });
    expect(saved.youtube_video_id).toBe(ID);
    const [, [payload]] = callsOf("insert")[0] as [string, [Record<string, unknown>]];
    expect(payload).toEqual({
      match_id: "m1",
      youtube_video_id: ID,
      youtube_url: `https://www.youtube.com/watch?v=${ID}`,
      status: "scheduled",
      is_enabled: true,
    });
    // The client must never send event_id / created_by (server derives them).
    expect(payload).not.toHaveProperty("event_id");
    expect(payload).not.toHaveProperty("created_by");
  });

  it("rejects an invalid URL with a helpful message and makes no network call", async () => {
    await expect(
      saveStream({ matchId: "m1", url: "https://vimeo.com/1", status: "live", isEnabled: true }),
    ).rejects.toMatchObject({ code: "invalid", message: expect.stringMatching(/youtube/i) });
    expect(h.state.tables).toHaveLength(0);
  });

  it("rejects pasted iframe HTML before saving", async () => {
    await expect(
      saveStream({
        matchId: "m1",
        url: `<iframe src="https://www.youtube.com/embed/${ID}"></iframe>`,
        status: "live",
        isEnabled: true,
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(h.state.tables).toHaveLength(0);
  });

  it("rejects an unknown status", async () => {
    await expect(
      saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "paused" as never, isEnabled: true }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("saveStream — update, enable/disable, status, concurrency", () => {
  const existing = { id: "s1", updated_at: "2026-10-14T10:00:00.123456+00:00" };

  it("replaces the URL and guards the write with the last-seen updated_at token", async () => {
    const other = "abcdefghijk";
    h.state.queue.push({ data: [row({ youtube_video_id: other, youtube_url: `https://www.youtube.com/watch?v=${other}` })], error: null });
    const saved = await saveStream({
      matchId: "m1",
      url: `https://www.youtube.com/live/${other}`,
      status: "scheduled",
      isEnabled: true,
      existing,
    });
    expect(saved.youtube_video_id).toBe(other);
    const eqs = callsOf("eq").map(([, a]) => a);
    expect(eqs).toContainEqual(["id", "s1"]);
    expect(eqs).toContainEqual(["updated_at", existing.updated_at]);
  });

  it("disables public playback", async () => {
    h.state.queue.push({ data: [row({ is_enabled: false })], error: null });
    const saved = await saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "scheduled", isEnabled: false, existing });
    expect(saved.is_enabled).toBe(false);
    expect((callsOf("update")[0][1][0] as Record<string, unknown>).is_enabled).toBe(false);
  });

  it("changes status independently (Live → Ended)", async () => {
    h.state.queue.push({ data: [row({ status: "live" })], error: null });
    await saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "live", isEnabled: true, existing });
    h.state.queue.push({ data: [row({ status: "ended" })], error: null });
    const ended = await saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "ended", isEnabled: true, existing });
    expect(ended.status).toBe("ended");
    expect((callsOf("update")[1][1][0] as Record<string, unknown>).status).toBe("ended");
  });

  it("reports a concurrent edit (no rows updated, but the row still exists) as a conflict", async () => {
    h.state.queue.push({ data: [], error: null }); // guarded update matched nothing
    h.state.queue.push({ data: { id: "s1" }, error: null }); // row still there → someone else edited
    await expect(
      saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "live", isEnabled: true, existing }),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("reports a vanished row as not_found", async () => {
    h.state.queue.push({ data: [], error: null });
    h.state.queue.push({ data: null, error: null });
    await expect(
      saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "live", isEnabled: true, existing }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("removeStream", () => {
  it("removes only the stream row", async () => {
    h.state.queue.push({ data: [{ id: "s1" }], error: null });
    await expect(removeStream("s1")).resolves.toBeUndefined();
    expect(callsOf("delete")).toHaveLength(1);
  });
  it("treats 0 deleted rows (already gone / RLS-hidden) as not_found", async () => {
    h.state.queue.push({ data: [], error: null });
    await expect(removeStream("s1")).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("error mapping never leaks database internals", () => {
  const leaky = 'new row violates row-level security policy for table "live_streams"';
  it.each([
    [{ code: "42501", message: leaky }, "permission"],
    [{ code: "PGRST301", message: "JWT expired" }, "permission"],
    [{ code: "23505", message: 'duplicate key value violates unique constraint "live_streams_match_id_key"' }, "duplicate"],
    [{ code: "23503", message: 'insert or update on table "live_streams" violates foreign key constraint' }, "match_missing"],
    [{ code: "23514", message: 'violates check constraint "live_streams_video_id_format"' }, "invalid"],
    [new TypeError("Failed to fetch"), "network"],
    [{ message: "something weird" }, "unknown"],
  ])("%j → %s", (err, expected) => {
    const e = toStreamError(err);
    expect(e).toBeInstanceOf(StreamError);
    expect(e.code).toBe(expected);
    expect(e.message).not.toMatch(/live_streams|row-level|constraint|violates|JWT/i);
  });

  it("surfaces a permission failure from the database through saveStream", async () => {
    h.state.queue.push({ data: null, error: { code: "42501", message: leaky } });
    await expect(
      saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "live", isEnabled: true }),
    ).rejects.toMatchObject({ code: "permission", message: expect.not.stringContaining("row-level") });
  });
});

describe("public reads", () => {
  it("asks only for enabled streams and drops malformed rows instead of rendering them", async () => {
    h.state.queue.push({
      data: [row(), row({ id: "bad", match_id: "m2", youtube_video_id: "x<script>" }), row({ id: "bad2", match_id: "m3", status: "weird" })],
      error: null,
    });
    const list = await fetchPublicStreamsForEvent("e1");
    expect(list.map((s) => s.id)).toEqual(["s1"]);
    expect(callsOf("eq").map(([, a]) => a)).toContainEqual(["is_enabled", true]);
  });
});

describe("visibility rules", () => {
  const base = toLiveStream(row()) as LiveStream;

  it("a disabled stream is never publicly visible or live", () => {
    const s = { ...base, is_enabled: false, status: "live" as const };
    expect(isPubliclyVisible(s)).toBe(false);
    expect(isStreamLive(s)).toBe(false);
  });
  it("a saved URL alone does not make a match live — only an enabled stream marked Live does", () => {
    expect(isStreamLive({ ...base, status: "scheduled" })).toBe(false);
    expect(isStreamLive({ ...base, status: "offline" })).toBe(false);
    expect(isStreamLive({ ...base, status: "ended" })).toBe(false);
    expect(isStreamLive({ ...base, status: "live" })).toBe(true);
  });
  it("handles missing records safely", () => {
    expect(isPubliclyVisible(null)).toBe(false);
    expect(isStreamLive(undefined)).toBe(false);
    expect(toLiveStream(null)).toBeNull();
  });
});

describe("stream lifecycle is separate from match lifecycle", () => {
  it("add / update / status change / remove only ever touch live_streams", async () => {
    const existing = { id: "s1", updated_at: "t" };
    h.state.queue.push({ data: row(), error: null });
    await saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "live", isEnabled: true });
    h.state.queue.push({ data: [row({ status: "ended" })], error: null });
    await saveStream({ matchId: "m1", url: `https://youtu.be/${ID}`, status: "ended", isEnabled: true, existing });
    h.state.queue.push({ data: [{ id: "s1" }], error: null });
    await removeStream("s1");
    expect(new Set(h.state.tables)).toEqual(new Set(["live_streams"]));
  });
});
