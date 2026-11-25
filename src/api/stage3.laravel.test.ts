import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;
const answer = (...responses: Response[]) => {
  const q = [...responses];
  fetchMock.mockImplementation(async (url: RequestInfo | URL) => (String(url).endsWith("/sanctum/csrf-cookie") ? json(204) : (q.shift() ?? json(500, {}))));
};
const calls = () => fetchMock.mock.calls.filter(([u]) => !String(u).endsWith("/csrf-cookie"))
  .map(([u, i]) => ({ method: (i as RequestInit | undefined)?.method ?? "GET", path: new URL(String(u)).pathname, body: (i as RequestInit | undefined)?.body ? JSON.parse((i as RequestInit).body as string) : undefined }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VITE_API_URL", "https://api.test");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("access (Laravel)", () => {
  it("maps /me/access to the UI shape, renaming organiser to organizer", async () => {
    answer(json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o1", name: "Org", slug: "org" }, role: "organiser", permissions: [] }] } }));
    const access = await import("@/api/access.laravel");
    expect(await access.fetchAccess("u1")).toEqual({ isSuperAdmin: false, managedOrgId: "o1", orgRole: "organizer" });
  });

  it("has no access without a user or memberships, and recognises a Super Admin", async () => {
    const access = await import("@/api/access.laravel");
    expect(await access.fetchAccess(null)).toEqual({ isSuperAdmin: false, managedOrgId: null, orgRole: null });
    answer(json(200, { data: { is_platform_admin: true, memberships: [] } }));
    expect(await access.fetchHomeKind("u1")).toBe("super_admin");
  });

  it("routes roles to the right home", async () => {
    const access = await import("@/api/access.laravel");
    answer(json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o", name: "O", slug: "o" }, role: "staff", permissions: [] }] } }));
    expect(await access.fetchHomeKind("u")).toBe("organizer");
    answer(json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o", name: "O", slug: "o" }, role: "viewer", permissions: [] }] } }));
    expect(await access.fetchHomeKind("u")).toBe("member");
  });
});

describe("organizations (Laravel)", () => {
  it("lists members under the organisation and translates roles both ways", async () => {
    answer(
      json(200, { data: [{ id: "m1", role: "organiser", user: { id: "u1", name: "Ada" } }] }),
      json(200, { data: { id: "m1" } }),
    );
    const orgs = await import("@/api/organizations.laravel");
    expect(await orgs.listOrganizationMembers("o1")).toEqual([{ id: "m1", user_id: "u1", role: "organizer", username: "Ada" }]);
    await orgs.changeMemberRole("m1", "organizer");
    expect(calls()[1]).toMatchObject({ method: "PATCH", path: "/api/v1/organisations/o1/members/m1", body: { role: "organiser" } });
  });

  it("lets a Super Admin create directly, and sends everyone else through an application", async () => {
    const orgs = await import("@/api/organizations.laravel");
    answer(json(200, { data: { email: "a@x.co", is_platform_admin: true } }), json(201, { data: { id: "o" } }));
    await orgs.createOrganization({ name: " New ", description: null });
    expect(calls()[1]).toMatchObject({ method: "POST", path: "/api/v1/admin/organisations", body: { name: "New", owner_email: "a@x.co" } });

    fetchMock.mockClear();
    answer(json(200, { data: { email: "b@x.co", is_platform_admin: false } }), json(201, { data: { status: "submitted" } }));
    await expect(orgs.createOrganization({ name: "N2", description: null })).rejects.toMatchObject({ code: "application_pending" });
    expect(calls()[1].path).toBe("/api/v1/organisation-applications");
  });
});

describe("adminUsers (Laravel)", () => {
  it("translates actions to endpoints", async () => {
    const admin = await import("@/api/adminUsers.laravel");
    answer(json(204), json(204), json(204), json(204));
    await admin.callAdminUsers({ action: "setDisabled", userId: "u1", disabled: true });
    await admin.callAdminUsers({ action: "deleteUser", userId: "u1" });
    await admin.callAdminUsers({ action: "resetPassword", userId: "u1" });
    await admin.callAdminUsers({ action: "setRole", userId: "u1", role: "super_admin" });
    expect(calls().map((c) => `${c.method} ${c.path}`)).toEqual([
      "PUT /api/v1/admin/users/u1/disabled", "DELETE /api/v1/admin/users/u1", "POST /api/v1/admin/users/u1/password-reset", "PUT /api/v1/admin/users/u1/platform-role",
    ]);
  });

  it("returns the list in the shape the page expects", async () => {
    const admin = await import("@/api/adminUsers.laravel");
    answer(
      json(200, { data: [{ id: "u1", name: "Ada", email: "a@x.co", platform_role: "super_admin", disabled: false, last_login_at: null, created_at: "2026-01-01", memberships: [{ organisation: { id: "o1", name: "Org" }, role: "organiser" }] }] }),
      json(200, { data: [{ id: "o1", name: "Org" }] }),
    );
    const res = await admin.callAdminUsers<{ users: Array<Record<string, unknown>>; organizations: unknown[] }>({ action: "list" });
    expect(res.users[0]).toMatchObject({ id: "u1", is_admin: true, memberships: [{ organization_id: "o1", role: "org_admin", organization_name: "Org" }] });
    expect(res.organizations).toEqual([{ id: "o1", name: "Org" }]);
  });

  it("refuses actions the backend does not offer", async () => {
    const admin = await import("@/api/adminUsers.laravel");
    await expect(admin.callAdminUsers({ action: "impersonate", userId: "u1" })).rejects.toMatchObject({ code: "UNSUPPORTED" });
  });
});
