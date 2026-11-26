import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
const answer = (...responses: Response[]) => {
  const q = [...responses];
  fetchMock.mockImplementation(async (url: RequestInfo | URL) => (String(url).endsWith("/sanctum/csrf-cookie") ? json(204) : (q.shift() ?? json(500, {}))));
};
const paths = () => fetchMock.mock.calls.filter(([u]) => !String(u).endsWith("/csrf-cookie")).map(([u, i]) => `${(i as RequestInit | undefined)?.method ?? "GET"} ${new URL(String(u)).pathname}`);
const access = () => json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o1" } }] } });
const row = { team_id: "a", name: "A", withdrawn: false, played: 1, wins: 1, draws: 0, losses: 0, points_for: 2, points_against: 0, diff: 2, points: 3, rank: 1, tied: false };

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("standings (Laravel)", () => {
  it("reads a member's table from the organisation endpoint", async () => {
    const s = await import("@/api/standings");
    answer(access(), json(200, { data: [row] }));
    expect(await s.fetchEventStandings("e1")).toHaveLength(1);
    expect(paths()[1]).toBe("GET /api/v1/organisations/o1/events/e1/standings");
  });

  it("falls back to the public table for visitors", async () => {
    const s = await import("@/api/standings");
    answer(json(401, { message: "Unauthenticated.", code: "unauthenticated" }), json(200, { data: [row] }));
    expect(await s.fetchEventStandings("e1")).toHaveLength(1);
    expect(paths()[1]).toBe("GET /api/v1/events/e1/standings");
  });

  it("reads history and recalculates", async () => {
    const s = await import("@/api/standings");
    answer(access(), json(200, { data: [{ id: "s1", match_id: "m1", cause: "result", created_at: "x", rows: [row] }] }), access(), json(200, { data: [row] }));
    expect((await s.fetchStandingsHistory("e1"))[0].cause).toBe("result");
    await s.recalculateStandings("e1");
    expect(paths().filter((p) => !p.includes("/me/access"))).toEqual(["GET /api/v1/organisations/o1/events/e1/standings/history", "POST /api/v1/organisations/o1/events/e1/standings/recalculate"]);
  });
});
