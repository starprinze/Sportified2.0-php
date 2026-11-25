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
  return { method: (i as RequestInit | undefined)?.method ?? "GET", path: url.pathname, body: (i as RequestInit | undefined)?.body ? JSON.parse((i as RequestInit).body as string) : undefined };
});
const access = (org: string) => json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: org } }] } });
const entry = (o: Record<string, unknown> = {}) => ({ id: "t1", event_id: "e1", team_id: "T1", name: "Lions", captain: "Ada", department: "Law", logo_url: null, roster_notes: null, ...o });

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("teams (Laravel)", () => {
  it("lists an event's entries as the rows the pages read, and updates entry then team identity", async () => {
    const teams = await import("@/api/teams.laravel");
    answer(access("o1"), json(200, { data: [entry()] }), json(200, { data: entry() }), json(200, { data: {} }));
    const rows = await teams.listEventTeams<{ id: string; captain: string; roster: string | null }>("e1");
    expect(rows[0]).toMatchObject({ id: "t1", captain: "Ada", roster: null });
    await teams.updateTeam("t1", { name: "Lions 2", captain: "Bo", department: "Arts", roster: "x", logo_url: null });
    expect(calls().slice(2).map((c) => `${c.method} ${c.path}`)).toEqual(["PATCH /api/v1/organisations/o1/entries/t1", "PATCH /api/v1/organisations/o1/teams/T1"]);
  });

  it("surfaces a duplicate-name conflict instead of merging", async () => {
    const teams = await import("@/api/teams.laravel");
    answer(access("o1"), json(409, { message: "This organisation already has a team with that name.", code: "possible_duplicate", meta: { candidates: [{ id: "T1" }] } }));
    await expect(teams.addTeam({ eventId: "e1", name: "Lions", captain: "", department: "" })).rejects.toMatchObject({ status: 409, code: "possible_duplicate" });
  });

  it("builds the team profile from the public endpoint and treats 404 as null", async () => {
    const teams = await import("@/api/teams.laravel");
    const ev = { id: "e1", name: "Cup" };
    answer(json(200, { data: { team: entry(), event: ev, appearances: [{ id: "t9", name: "Lions", event: { id: "e2", name: "Old Cup" } }] } }), json(401, { message: "x", code: "unauthenticated" }), json(404, { message: "nf", code: "not_found" }));
    const p = await teams.fetchTeamProfile("t1");
    expect(p?.sameNameTeams.map((t) => t.id)).toEqual(["t1", "t9"]);
    expect(p?.canManage).toBe(false);
    expect(p?.eventsById.e2).toBeTruthy();
    expect(await teams.fetchTeamProfile("missing")).toBeNull();
  });
});

describe("players (Laravel)", () => {
  it("lists, adds, updates and removes roster rows under the entry's organisation", async () => {
    const players = await import("@/api/players.laravel");
    answer(access("o1"), json(200, { data: [{ id: "r1", team_id: "t1", event_id: "e1", name: "Ada", jersey_number: 1, position: null, photo_url: null, is_captain: false }] }), json(201, { data: {} }), json(200, { data: {} }), json(204));
    expect(await players.listPlayers("t1")).toHaveLength(1);
    await players.addPlayer("t1", "e1", { name: " Bo ", jersey_number: 2 });
    await players.updatePlayer("r1", { position: "GK" });
    await players.deletePlayer("r1");
    const c = calls().slice(1);
    expect(c.map((x) => `${x.method} ${x.path}`)).toEqual([
      "GET /api/v1/organisations/o1/entries/t1/roster", "POST /api/v1/organisations/o1/entries/t1/roster",
      "PATCH /api/v1/organisations/o1/roster/r1", "DELETE /api/v1/organisations/o1/roster/r1",
    ]);
    expect(c[1].body).toMatchObject({ name: "Bo", jersey_number: 2 });
  });
});
