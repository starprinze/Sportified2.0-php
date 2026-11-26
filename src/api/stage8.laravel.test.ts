import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
const answer = (...responses: Response[]) => {
  const q = [...responses];
  fetchMock.mockImplementation(async (url: RequestInfo | URL) => (String(url).endsWith("/sanctum/csrf-cookie") ? json(204) : (q.shift() ?? json(500, {}))));
};
const calls = () => fetchMock.mock.calls.filter(([u]) => !String(u).endsWith("/csrf-cookie")).map(([u, i]) => ({
  method: (i as RequestInit | undefined)?.method ?? "GET", path: new URL(String(u)).pathname + new URL(String(u)).search,
  body: (i as RequestInit | undefined)?.body ? JSON.parse((i as RequestInit).body as string) : undefined,
}));

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("predictions (Laravel)", () => {
  it("never sends a user id: the session decides who is predicting", async () => {
    const p = await import("@/api/predictions.laravel");
    answer(json(200, { data: { choice: "team_a" } }), json(200, { data: { choice: "draw" } }), json(204));
    expect(await p.getMyPrediction("m1", "someone-else")).toBe("team_a");
    await p.savePrediction("m1", "someone-else", "draw");
    await p.clearPrediction("m1", "someone-else");
    const c = calls();
    expect(c.map((x) => `${x.method} ${x.path}`)).toEqual(["GET /api/v1/matches/m1/prediction", "PUT /api/v1/matches/m1/prediction", "DELETE /api/v1/matches/m1/prediction"]);
    expect(c[1].body).toEqual({ choice: "draw" });
    expect(JSON.stringify(c)).not.toContain("someone-else");
  });

  it("returns null when there is no pick, and surfaces a closed match", async () => {
    const p = await import("@/api/predictions.laravel");
    answer(json(200, { data: null }), json(422, { message: "Predictions for this match are closed.", code: "predictions_closed" }));
    expect(await p.getMyPrediction("m1", "u")).toBeNull();
    await expect(p.savePrediction("m1", "u", "team_a")).rejects.toMatchObject({ status: 422, code: "predictions_closed" });
  });

  it("reads one event's leaderboard and counts, and has no all-events ranking", async () => {
    const p = await import("@/api/predictions.laravel");
    answer(json(200, { data: [{ rank: 1, user_id: "u1", username: "ada", total_points: 20, correct_predictions: 2 }] }), json(200, { data: { count: 7 } }));
    expect(await p.fetchEventLeaderboard("e1", 10)).toEqual([{ event_id: "e1", rank: 1, user_id: "u1", username: "ada", total_points: 20, correct_predictions: 2 }]);
    expect(await p.countPredictionsForMatches(["m1"], "e1")).toBe(7);
    expect(calls()[0].path).toBe("/api/v1/events/e1/leaderboard?limit=10");
    await expect(p.fetchTopPredictors()).rejects.toMatchObject({ code: "not_available" });
  });
});
