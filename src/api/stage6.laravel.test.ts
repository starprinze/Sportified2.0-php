import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
const answer = (...responses: Response[]) => {
  const q = [...responses];
  fetchMock.mockImplementation(async (url: RequestInfo | URL) => (String(url).endsWith("/sanctum/csrf-cookie") ? json(204) : (q.shift() ?? json(500, {}))));
};
const calls = () => fetchMock.mock.calls.filter(([u]) => !String(u).endsWith("/csrf-cookie")).map(([u, i]) => {
  const url = new URL(String(u));
  return { method: (i as RequestInit | undefined)?.method ?? "GET", path: url.pathname, search: url.search, body: (i as RequestInit | undefined)?.body ? JSON.parse((i as RequestInit).body as string) : undefined };
});
const accessRes = () => json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o1" } }] } });
const dto = (o: Record<string, unknown> = {}) => ({
  id: "m1", event_id: "e1", bracket: "main", round: 1, match_number: 1, team_a: { id: "a", name: "A" }, team_b: { id: "b", name: "B" },
  score_a: null, score_b: null, status: "upcoming", outcome: null, winner_id: null, scheduled_at: null, venue: null, finished_at: null,
  cancel_reason: null, phase: null, summary: null, prediction_deadline: null, ...o,
});

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("matches (Laravel)", () => {
  it("maps server statuses to the UI vocabulary on public lists", async () => {
    const m = await import("@/api/matches.laravel");
    answer(json(200, { data: [dto({ status: "finished", score_a: 2, score_b: 1 }), dto({ id: "m2", status: "live", phase: "halftime" })] }));
    const rows = await m.listPublicMatches<{ status: string }>();
    expect(rows.map((r) => r.status)).toEqual(["completed", "halftime"]);
    expect(calls()[0]).toMatchObject({ method: "GET", path: "/api/v1/matches" });
  });

  it("falls back to the public view for visitors who are not members", async () => {
    const m = await import("@/api/matches.laravel");
    answer(json(401, { message: "Unauthenticated.", code: "unauthenticated" }), json(200, { data: [dto()] }));
    const rows = await m.fetchEventMatches<{ id: string; status: string }>("e1");
    expect(rows[0]).toMatchObject({ id: "m1", status: "pending" });
    expect(calls()[1].path).toBe("/api/v1/events/e1/matches");
  });

  it("scores without finishing, and finishes only through completeMatch", async () => {
    const m = await import("@/api/matches.laravel");
    answer(accessRes(), json(200, { data: [dto({ status: "live" })] }), json(200, { data: dto({ status: "live", score_a: 1, score_b: 0 }) }), json(200, { data: dto({ status: "finished" }) }));
    await m.fetchLiveControlMatches("e1"); // learns the organisation of the match
    await m.updateMatchScore("m1", { score_a: 1, score_b: 0 });
    await m.completeMatch("m1", null);
    const c = calls().slice(2);
    expect(c.map((x) => `${x.method} ${x.path}`)).toEqual(["PUT /api/v1/organisations/o1/matches/m1/score", "POST /api/v1/organisations/o1/matches/m1/finish"]);
  });
});

describe("fixtures and match actions (Laravel)", () => {
  it("starts an upcoming match before scoring and never calls finish from submitScore", async () => {
    const f = await import("@/api/fixtures.laravel");
    answer(accessRes(), json(200, { data: dto() }), json(200, { data: dto({ status: "live" }) }), json(200, { data: dto({ status: "live" }) }));
    await f.submitScore("m1", 2, 0);
    expect(calls().slice(1).map((c) => `${c.method} ${c.path.split("/matches/")[1]}`)).toEqual(["GET m1", "POST m1/start", "PUT m1/score"]);
  });

  it("surfaces server refusals and states what is unavailable", async () => {
    const f = await import("@/api/fixtures.laravel");
    answer(accessRes(), json(422, { message: "Automatic fixtures for 'swiss' are not available.", code: "format_not_supported" }));
    await expect(f.generateFixtures("e1", [], "swiss")).rejects.toMatchObject({ code: "format_not_supported" });
    await expect(f.reopenMatch()).rejects.toMatchObject({ code: "not_available" });
    const a = await import("@/api/matchActions.laravel");
    await expect(a.recordWalkover()).rejects.toMatchObject({ code: "not_available" });
  });

  it("maps phases and cancel onto explicit server actions", async () => {
    const a = await import("@/api/matchActions.laravel");
    answer(accessRes(), json(200, { data: dto() }), json(200, { data: dto({ status: "live" }) }), json(200, { data: dto({ status: "live", phase: "halftime" }) }), accessRes(), json(200, { data: dto({ status: "cancelled" }) }));
    await a.setMatchStatus("m1", "halftime");
    await a.setMatchStatus("m1", "cancelled");
    expect(calls().filter((c) => c.path.includes("/matches/")).map((c) => `${c.method} ${c.path.split("/matches/")[1]}`)).toEqual(["GET m1", "POST m1/start", "PUT m1/phase", "POST m1/cancel"]);
  });
});
