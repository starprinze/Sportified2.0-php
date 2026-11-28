import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
const answer = (...rs: Array<Response | (() => Response)>) => {
  const q = [...rs];
  fetchMock.mockImplementation(async (u: RequestInfo | URL) => {
    if (String(u).endsWith("/csrf-cookie")) return json(204);
    const n = q.shift();
    return typeof n === "function" ? n() : (n ?? json(500, {}));
  });
};
const routed = (routes: Record<string, () => Response>) => fetchMock.mockImplementation(async (u: RequestInfo | URL) => {
  const url = String(u);
  if (url.endsWith("/csrf-cookie")) return json(204);
  const key = Object.keys(routes).find((k) => url.includes(k));
  return key ? routes[key]() : json(404, { message: "nope", code: "not_found" });
});
const paths = () => fetchMock.mock.calls.filter(([u]) => !String(u).endsWith("/csrf-cookie")).map(([u, i]) => `${(i as RequestInit | undefined)?.method ?? "GET"} ${new URL(String(u)).pathname}${new URL(String(u)).search}`);

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const mdto = (o: Record<string, unknown> = {}) => ({ id: "m1", event_id: "e1", round: 1, match_number: 1, status: "live", phase: null, score_a: 1, score_b: 0, team_a: { id: "a", name: "Reds" }, team_b: { id: "b", name: "Blues" }, ...o });

describe("dashboards / profile / analytics (Laravel)", () => {
  it("maps the organisation and platform overviews to the UI shapes", async () => {
    const d = await import("@/api/dashboards.laravel");
    const m = { id: "m1", event_id: "e1", event_name: "Cup", round: 2, team_a: "A", team_b: "B", score_a: 1, score_b: 2, scheduled_at: null };
    answer(json(200, { data: { org: { id: "o1", name: "Org", slug: "org", description: null }, counts: { events: 2, teams: 8, live: 1, predictions_today: 5 }, activity: [], live_matches: [m], upcoming_matches: [] } }),
      json(200, { data: { organisations: 3, events: 4, users: 5, live_matches: 1, predictions_today: 2, total_predictions: 9, media_items: 7, activity: [], live_now: [m] } }));
    const o = await d.fetchOrganizerOverview("o1");
    expect(o.counts).toEqual({ events: 2, teams: 8, live: 1, predictionsToday: 5 });
    expect(o.liveMatches[0]).toMatchObject({ eventName: "Cup", teamA: "A", scoreB: 2 });
    expect(await d.fetchPlatformOverview()).toMatchObject({ organizations: 3, users: 5, totalPredictions: 9, mediaItems: 7 });
    expect(paths()).toEqual(["GET /api/v1/organisations/o1/overview", "GET /api/v1/admin/overview"]);
  });

  it("reads the profile from /me/overview and saves a blank username as null", async () => {
    const p = await import("@/api/profile.laravel");
    answer(json(200, { data: { username: "ada", points: 20, history: [] } }), json(200, { data: {} }));
    expect(await p.fetchProfileOverview("ignored")).toMatchObject({ username: "ada", points: 20 });
    await p.saveUsername("ignored", "   ");
    const body = JSON.parse(String((fetchMock.mock.calls.at(-1)![1] as RequestInit).body));
    expect(body).toEqual({ username: null });
  });

  it("builds prediction activity from public per-match counts, tolerating a hidden event", async () => {
    const a = await import("@/api/analytics.laravel");
    routed({
      "/me/access": () => json(200, { data: { memberships: [{ organisation: { id: "o1" } }] } }),
      "/organisations/o1/events/e1/matches": () => json(200, { data: [mdto()] }),
      "/events/e1/predictions/count": () => json(200, { data: { count: 3, per_match: { m1: 3 } } }),
      "/organisations/o1/events/e2/matches": () => json(200, { data: [mdto({ id: "m2", event_id: "e2", round: 0 })] }),
      "/events/e2/predictions/count": () => json(404, { message: "x", code: "not_found" }),
    });
    const r = await a.fetchPredictionActivity(["e1", "e2"]);
    expect(r.counts).toEqual({ m1: 3 });
    expect(r.matches.map((m) => m.id)).toEqual(["m2", "m1"]);
  });
});

describe("home (Laravel)", () => {
  it("assembles the home data from public endpoints and reports a failed section", async () => {
    const h = await import("@/api/home.laravel");
    routed({
      "/events?": () => json(200, { data: [{ id: "e1", name: "Cup", sport: "football", start_date: "2026-01-01", end_date: "2026-01-02", status: "live", teams_count: 2 }] }),
      "status=live": () => json(200, { data: [mdto()] }),
      "status=upcoming": () => json(500, { message: "boom" }),
      "status=finished": () => json(200, { data: [mdto({ status: "finished" })] }),
      "/matches?limit=100": () => json(200, { data: [mdto(), mdto({ id: "m2", status: "upcoming" })] }),
      "/events/e1/media": () => json(200, { data: [] }),
    });
    const d = await h.fetchHomeData();
    expect(d.failed).toEqual(["upcoming"]);
    expect(d.liveMatches).toHaveLength(1);
    expect(d.recentResults[0]).toMatchObject({ status: "completed" });
    expect(d.teams).toHaveLength(2);
    expect(d.matches.map((m) => (m as { status: string }).status)).toEqual(["live", "pending"]);
    expect(d.topPlayers).toEqual([]);
  });
});

describe("engagement (Laravel)", () => {
  it("reads publicly, reacts with a client id and writes commentary inside the organisation", async () => {
    const e = await import("@/api/engagement.laravel");
    answer(json(200, { data: [{ emoji: "🔥", client_id: "c1" }] }), json(201, { data: { ok: true } }), json(200, { data: [{ id: "c" }] }),
      json(200, { data: { memberships: [{ organisation: { id: "o1" } }] } }), json(201, { data: {} }));
    expect(await e.listReactions("m1")).toHaveLength(1);
    await e.addReaction("m1", "🔥", "client-token-1");
    expect(await e.listCommentary("m1")).toHaveLength(1);
    await e.addCommentary({ matchId: "m1", body: "Goal", minute: 3, eventType: "goal" });
    expect(paths()).toEqual(["GET /api/v1/matches/m1/reactions", "POST /api/v1/matches/m1/reactions", "GET /api/v1/matches/m1/commentary", "GET /api/v1/me/access", "POST /api/v1/organisations/o1/matches/m1/commentary"]);
  });
});

describe("realtime by polling", () => {
  it("diff reports inserts, updates and deletes", async () => {
    const { diff } = await import("@/api/realtime.laravel");
    const first = diff(new Map(), [{ id: "a", v: 1 }, { id: "b", v: 1 }]);
    const second = diff(first.next, [{ id: "a", v: 2 }, { id: "c", v: 1 }]);
    expect(second.changes.map((c) => c.type).sort()).toEqual(["DELETE", "INSERT", "UPDATE"]);
    expect(diff(second.next, [{ id: "a", v: 2 }, { id: "c", v: 1 }]).changes).toEqual([]);
  });

  it("treats the first read as a baseline, reports later changes, reports status and stops on unsubscribe", async () => {
    vi.useFakeTimers();
    const rt = await import("@/api/realtime.laravel");
    let rows = [{ id: "m1", status: "live", score_a: 0 }];
    routed({ "/events/e1/matches": () => json(200, { data: rows }), "/me/access": () => json(200, { data: { memberships: [{ organisation: { id: "o1" } }] } }), "/organisations/o1/events/e1/matches": () => json(200, { data: rows }) });
    const seen: string[] = [];
    const status: boolean[] = [];
    const stop = rt.subscribeToChanges({ kind: "matches", eventId: "e1", onStatus: (c) => status.push(c) }, (c) => seen.push(c.type));
    await vi.advanceTimersByTimeAsync(10);
    expect(seen).toEqual([]);
    expect(status).toEqual([true]);
    rows = [{ id: "m1", status: "live", score_a: 1 }];
    await vi.advanceTimersByTimeAsync(rt.POLL_MS + 10);
    expect(seen).toEqual(["UPDATE"]);
    stop();
    const calls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(rt.POLL_MS * 3);
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it("reports a dropped connection and recovers", async () => {
    vi.useFakeTimers();
    const rt = await import("@/api/realtime.laravel");
    let up = false;
    routed({ "/matches/m1/commentary": () => (up ? json(200, { data: [] }) : json(500, { message: "down" })) });
    const status: boolean[] = [];
    const stop = rt.subscribeToChanges({ kind: "match-events", matchId: "m1", onStatus: (c) => status.push(c) }, () => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(status).toEqual([false]);
    up = true;
    await vi.advanceTimersByTimeAsync(rt.POLL_MS * 3);
    expect(status).toEqual([false, true]);
    stop();
  });
});
