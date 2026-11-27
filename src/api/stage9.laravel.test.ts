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
const access = () => json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o1" } }] } });

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("notifications (Laravel)", () => {
  it("lists the inbox, returns nothing for signed-out visitors and marks read in one call", async () => {
    const n = await import("@/api/notifications.laravel");
    answer(json(200, { data: [{ id: "n1", type: "result", title: "T", body: null, event_id: null, created_at: "x", read_at: null }] }), json(401, { message: "Unauthenticated.", code: "unauthenticated" }), json(200, { data: { marked: 2 } }));
    expect(await n.listRecentNotifications(10)).toHaveLength(1);
    expect(await n.listRecentNotifications()).toEqual([]);
    await n.markNotificationsRead(["a", "b"]);
    await n.markNotificationsRead([]);
    const c = calls();
    expect(c[0].path).toBe("/api/v1/me/notifications?limit=10");
    expect(c[2]).toMatchObject({ method: "POST", path: "/api/v1/me/notifications/read", body: { ids: ["a", "b"] } });
    expect(c).toHaveLength(3);
  });

  it("publishes under the event's organisation and clears only with confirmation", async () => {
    const n = await import("@/api/notifications.laravel");
    answer(access(), json(201, { data: {} }), access(), json(204));
    await n.publishNotification({ type: "reminder", title: "Soon", body: null, eventId: "e1" });
    await n.deleteAllNotifications();
    const c = calls().filter((x) => !x.path.includes("/me/access"));
    expect(c[0]).toMatchObject({ method: "POST", path: "/api/v1/organisations/o1/announcements", body: { type: "reminder", title: "Soon", event_id: "e1" } });
    expect(c[1]).toMatchObject({ method: "DELETE", path: "/api/v1/organisations/o1/announcements", body: { confirm: true } });
  });

  it("reads and updates preferences and follows events", async () => {
    const n = await import("@/api/notifications.laravel");
    const prefs = { in_app: true, email: true, muted_types: ["reminder"] };
    answer(json(200, { data: prefs }), json(200, { data: { in_app: true, email: false, muted_types: [] } }), json(200, { data: { following: true } }), json(204));
    expect(await n.getNotificationPreferences()).toEqual(prefs);
    expect((await n.updateNotificationPreferences({ email: false })).email).toBe(false);
    await n.followEvent("e1");
    await n.unfollowEvent("e1");
    expect(calls().map((c) => `${c.method} ${c.path}`)).toEqual(["GET /api/v1/me/notification-preferences", "PUT /api/v1/me/notification-preferences", "PUT /api/v1/events/e1/follow", "DELETE /api/v1/events/e1/follow"]);
  });
});
