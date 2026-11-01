import { beforeEach, describe, expect, it, vi } from "vitest";

// Controllable stand-in for the backend client. A resolver decides each query's result.
interface Q { table: string; eq: Record<string, unknown>; ins: Record<string, unknown[]>; head: boolean; op: string; payload?: unknown }
const h = vi.hoisted(() => ({
  resolver: (_q: unknown): { data?: unknown; error?: unknown; count?: number } => ({ data: [] }),
  rpc: vi.fn(),
  signIn: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), reset: vi.fn(), update: vi.fn(),
  getUser: vi.fn(), getSession: vi.fn(), listeners: [] as Array<(e: string, s: unknown) => void>,
  upserts: [] as unknown[],
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const q: Q = { table, eq: {}, ins: {}, head: false, op: "select" };
    const b: Record<string, unknown> = {};
    for (const m of ["order", "limit", "neq", "gte", "not", "lt", "gt", "or", "range"]) b[m] = () => b;
    b.select = (_c?: string, o?: { head?: boolean }) => { q.head = !!o?.head; return b; };
    b.upsert = (p: unknown) => { q.op = "upsert"; q.payload = p; h.upserts.push(p); return b; };
    b.eq = (c: string, v: unknown) => { q.eq[c] = v; return b; };
    b.in = (c: string, v: unknown[]) => { q.ins[c] = v; return b; };
    b.maybeSingle = () => Promise.resolve(h.resolver(q));
    b.single = () => Promise.resolve(h.resolver(q));
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(h.resolver(q)).then(res, rej);
    return b;
  };
  return {
    supabase: {
      from, rpc: h.rpc,
      auth: {
        signInWithPassword: h.signIn, signUp: h.signUp, signOut: h.signOut,
        resetPasswordForEmail: h.reset, updateUser: h.update, getUser: h.getUser, getSession: h.getSession,
        onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
          h.listeners.push(cb);
          return { data: { subscription: { unsubscribe: () => { h.listeners = h.listeners.filter((l) => l !== cb); } } } };
        },
      },
    },
  };
});

import { ApiError, toApiError } from "@/api/errors";
import * as auth from "@/api/auth";
import { fetchAccess, fetchHomeKind } from "@/api/access";
import { fetchProfileOverview, saveUsername } from "@/api/profile";
import { fetchOrganizerOverview, fetchPlatformOverview } from "@/api/dashboards";

beforeEach(() => {
  h.resolver = () => ({ data: [] });
  h.upserts = []; h.listeners = [];
  for (const f of [h.rpc, h.signIn, h.signUp, h.signOut, h.reset, h.update, h.getUser, h.getSession]) f.mockReset();
});

describe("errors", () => {
  it("keeps the backend message and code", () => {
    const e = toApiError({ message: "Invalid login credentials", code: "400" });
    expect(e).toBeInstanceOf(ApiError);
    expect(e.message).toBe("Invalid login credentials");
    expect(e.code).toBe("400");
  });
  it("falls back when there is no message", () => expect(toApiError(null, "Nope").message).toBe("Nope"));
  it("does not re-wrap an ApiError", () => { const e = new ApiError("x"); expect(toApiError(e)).toBe(e); });
});

describe("auth", () => {
  it("throws an ApiError carrying the original message when sign-in fails", async () => {
    h.signIn.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    await expect(auth.signInWithPassword("a@b.co", "x")).rejects.toThrow("Invalid login credentials");
    await expect(auth.signInWithPassword("a@b.co", "x")).rejects.toBeInstanceOf(ApiError);
  });
  it("passes the redirect through on sign-up and password reset", async () => {
    h.signUp.mockResolvedValue({ error: null }); h.reset.mockResolvedValue({ error: null });
    await auth.signUp("a@b.co", "pw", "https://app.test");
    expect(h.signUp).toHaveBeenCalledWith({ email: "a@b.co", password: "pw", options: { emailRedirectTo: "https://app.test" } });
    await auth.requestPasswordReset("a@b.co", "https://app.test/reset-password");
    expect(h.reset).toHaveBeenCalledWith("a@b.co", { redirectTo: "https://app.test/reset-password" });
  });
  it("adminExists is null (unknown) on failure, never a guessed false", async () => {
    h.rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await auth.adminExists()).toBe(true);
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "down" } });
    expect(await auth.adminExists()).toBeNull();
  });
  it("claimFirstAdmin is true only when the server says so", async () => {
    h.rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await auth.claimFirstAdmin()).toBe(true);
    h.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await auth.claimFirstAdmin()).toBe(false);
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "Not authenticated" } });
    await expect(auth.claimFirstAdmin()).rejects.toThrow("Not authenticated");
  });
  it("onAuthChange returns a working unsubscribe", () => {
    const seen: string[] = [];
    const off = auth.onAuthChange((e) => seen.push(e));
    h.listeners.forEach((l) => l("SIGNED_IN", null));
    off();
    expect(h.listeners).toHaveLength(0);
    expect(seen).toEqual(["SIGNED_IN"]);
  });
});

describe("access resolution", () => {
  const table = (rows: Record<string, unknown>) => (q: Q) => ({ data: rows[q.table] ?? null });
  it("anonymous users get no access and make no queries", async () => {
    const spy = vi.fn(() => ({ data: null })); h.resolver = spy;
    expect(await fetchAccess(null)).toEqual({ isSuperAdmin: false, managedOrgId: null, orgRole: null });
    expect(spy).not.toHaveBeenCalled();
  });
  it("an owner is the owner of their organization, and can also be super admin", async () => {
    h.resolver = table({ user_roles: { role: "admin" }, organizations: { id: "org1" } });
    expect(await fetchAccess("u1")).toEqual({ isSuperAdmin: true, managedOrgId: "org1", orgRole: "owner" });
  });
  it("falls back to a membership and keeps its role", async () => {
    h.resolver = table({ organization_members: { organization_id: "org2", role: "staff" } });
    expect(await fetchAccess("u1")).toEqual({ isSuperAdmin: false, managedOrgId: "org2", orgRole: "staff" });
  });
  it("a user with nothing manages nothing", async () => {
    h.resolver = () => ({ data: null });
    expect(await fetchAccess("u1")).toEqual({ isSuperAdmin: false, managedOrgId: null, orgRole: null });
  });
  it("post-login home: super admin, then owner, then organizer/staff member, else member", async () => {
    h.resolver = table({ user_roles: { role: "admin" } });
    expect(await fetchHomeKind("u")).toBe("super_admin");
    h.resolver = table({ organizations: { id: "o" } });
    expect(await fetchHomeKind("u")).toBe("organizer");
    h.resolver = (q) => (q.table === "organization_members" && JSON.stringify(q.ins.role) === '["organizer","staff"]' ? { data: { organization_id: "o" } } : { data: null });
    expect(await fetchHomeKind("u")).toBe("organizer");
    h.resolver = () => ({ data: null });
    expect(await fetchHomeKind("u")).toBe("member");
  });
});

describe("profile", () => {
  it("sums points and returns the display name and history", async () => {
    h.resolver = (q) => ({
      profiles: { data: { username: "Ada" } },
      points: { data: [{ points: 10 }, { points: 10 }, { points: null }] },
      predictions: { data: [{ id: "p1", prediction: "team_a", created_at: "2026-01-01", match: null }] },
    } as Record<string, { data: unknown }>)[q.table];
    expect(await fetchProfileOverview("u")).toMatchObject({ username: "Ada", points: 20, history: [{ id: "p1" }] });
  });
  it("blank display name is stored as null", async () => {
    await saveUsername("u1", "   ");
    expect(h.upserts[0]).toEqual({ user_id: "u1", username: null });
    await saveUsername("u1", "  Ada ");
    expect(h.upserts[1]).toEqual({ user_id: "u1", username: "Ada" });
  });
  it("surfaces a save failure with its message", async () => {
    h.resolver = () => ({ error: { message: "permission denied" } });
    await expect(saveUsername("u1", "x")).rejects.toThrow("permission denied");
  });
});

describe("dashboards", () => {
  it("organizer overview is empty (and cheap) when the organization has no events", async () => {
    h.resolver = (q) => (q.table === "organizations" ? { data: { id: "o", name: "Org", slug: "org", description: null } } : { data: [] });
    const o = await fetchOrganizerOverview("o");
    expect(o.org?.name).toBe("Org");
    expect(o.counts).toEqual({ events: 0, teams: 0, live: 0, predictionsToday: 0 });
  });
  it("organizer overview maps counts, activity and live/upcoming matches", async () => {
    const m = (id: string) => ({ id, event_id: "e1", round: 2, score_a: 1, score_b: 0, scheduled_at: null,
      event: { name: "Cup" }, team_a: { name: "Lions" }, team_b: null });
    h.resolver = (q) => {
      if (q.table === "organizations") return { data: { id: "o", name: "Org", slug: "org", description: "d" } };
      if (q.table === "events") return { data: [{ id: "e1" }] };
      if (q.table === "teams") return { data: null, count: 8 };
      if (q.table === "notifications") return { data: [{ id: "n1", title: "T", body: null, created_at: "x" }] };
      if (q.table === "predictions") return { data: null, count: 5 };
      if (q.table === "matches" && q.head) return { data: null, count: 2 };
      if (q.table === "matches") return { data: [m("m1")] };
      return { data: [] };
    };
    const o = await fetchOrganizerOverview("o");
    expect(o.counts).toEqual({ events: 1, teams: 8, live: 2, predictionsToday: 5 });
    expect(o.activity).toHaveLength(1);
    expect(o.liveMatches[0]).toMatchObject({ teamA: "Lions", teamB: "TBD", eventName: "Cup", scoreA: 1 });
  });
  it("organizer overview reports a failed organization lookup instead of pretending it is empty", async () => {
    h.resolver = () => ({ data: null, error: { message: "network down" } });
    await expect(fetchOrganizerOverview("o")).rejects.toThrow("network down");
  });
  it("platform overview maps every metric and fails loudly when the backend is unreachable", async () => {
    h.resolver = (q) => (q.head ? { data: null, count: q.table === "profiles" ? 42 : 3 } : { data: [] });
    expect(await fetchPlatformOverview()).toMatchObject({ organizations: 3, users: 42, mediaItems: 3, activity: [], liveNow: [] });
    h.resolver = () => ({ data: null, error: { message: "unreachable" } });
    await expect(fetchPlatformOverview()).rejects.toThrow("unreachable");
  });
});
