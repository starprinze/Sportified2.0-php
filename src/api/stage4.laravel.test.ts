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
const ev = (o: Partial<Record<string, unknown>> = {}) => ({ id: "e1", name: "Cup", slug: "cup", description: null, sport: "football", start_date: "2027-01-01", end_date: "2027-01-02", status: "upcoming", format: "single_elim", visibility: "public", organisation: { id: "o1", name: "Org" }, ...o });
const access = (admin: boolean, org: string | null) => json(200, { data: { is_platform_admin: admin, memberships: org ? [{ organisation: { id: org } }] : [] } });

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("events (Laravel)", () => {
  it("reads the public directory and one public event, treating 404 as null", async () => {
    const events = await import("@/api/events.laravel");
    answer(json(200, { data: [ev()] }), json(404, { message: "Not found.", code: "not_found" }));
    expect(await events.listActiveEvents()).toHaveLength(1);
    expect(await events.getEvent("missing")).toBeNull();
    expect(calls()[0]).toMatchObject({ method: "GET", path: "/api/v1/events" });
  });

  it("lists a member's own organisation, adds organization_id to rows, and remembers it for later writes", async () => {
    const events = await import("@/api/events.laravel");
    answer(access(false, "o1"), json(200, { data: [ev()] }), json(204), json(204));
    const rows = await events.listManagedEvents<{ organization_id: string }>(null);
    expect(rows[0].organization_id).toBe("o1");
    expect(calls()[1].path).toBe("/api/v1/organisations/o1/events");

    await events.setEventStatus("e1", "ongoing");
    await events.deleteEvent("e1");
    expect(calls().slice(2).map((c) => `${c.method} ${c.path}`)).toEqual([
      "PUT /api/v1/organisations/o1/events/e1/status", "DELETE /api/v1/organisations/o1/events/e1",
    ]);
  });

  it("lets a Super Admin list the whole platform", async () => {
    const events = await import("@/api/events.laravel");
    answer(access(true, null), json(200, { data: [ev({ id: "e9", organisation: { id: "o9", name: "Z" } })] }));
    expect(await events.listEventsForReports()).toHaveLength(1);
    expect(calls()[1].path).toBe("/api/v1/admin/events");
  });

  it("creates published events in the given organisation, and refuses to guess one for a Super Admin", async () => {
    const events = await import("@/api/events.laravel");
    answer(json(201, { data: {} }));
    await events.createEvent({ name: "N", sport: "football" }, "o1");
    expect(calls()[0]).toMatchObject({ method: "POST", path: "/api/v1/organisations/o1/events", body: { name: "N", visibility: "public" } });

    fetchMock.mockClear();
    answer(access(true, null));
    await expect(events.createEvent({ name: "N" }, null)).rejects.toMatchObject({ code: "no_organization" });
  });

  it("sends an edit with a status change as a field PATCH plus a status PUT", async () => {
    const events = await import("@/api/events.laravel");
    answer(access(false, "o1"), json(200, { data: {} }), json(200, { data: {} }));
    await events.updateEvent("e1", { name: "Renamed", status: "completed" });
    expect(calls().slice(1).map((c) => `${c.method} ${c.path} ${JSON.stringify(c.body)}`)).toEqual([
      'PATCH /api/v1/organisations/o1/events/e1 {"name":"Renamed"}', 'PUT /api/v1/organisations/o1/events/e1/status {"status":"completed"}',
    ]);
  });

  it("scopes dashboard pickers to non-archived events of the organisation", async () => {
    const events = await import("@/api/events.laravel");
    answer(json(200, { data: [ev()] }));
    expect(await events.listScopedEvents({ organizationId: "o1", includeSport: true })).toEqual([{ id: "e1", name: "Cup", sport: "football" }]);
    expect(calls()[0].search).toContain("active=true");
  });
});

describe("settings (Laravel)", () => {
  it("reads public settings by key and saves them as admin", async () => {
    const settings = await import("@/api/settings.laravel");
    answer(json(200, { data: { "cloudinary.cloud_name": "demo", other: null } }), json(200, { data: {} }));
    expect(await settings.getPublicSettings(["cloudinary.cloud_name", "other"])).toEqual({ "cloudinary.cloud_name": "demo", other: null });
    expect(calls()[0].search).toContain("keys%5B%5D=cloudinary.cloud_name");
    await settings.savePublicSettings({ a: "b" });
    expect(calls()[1]).toMatchObject({ method: "PUT", path: "/api/v1/admin/settings", body: { values: { a: "b" } } });
  });
});
