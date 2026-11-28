import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The client caches its CSRF fetch for the page's lifetime, so every test gets a fresh copy of the module.
type Client = typeof import("@/api/http/client");
let ApiError: typeof import("@/api/errors").ApiError;
let buildUrl: Client["buildUrl"], http: Client["http"], httpData: Client["httpData"], onUnauthenticated: Client["onUnauthenticated"], ensureCsrfCookie: Client["ensureCsrfCookie"];

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), init: (init ?? {}) as RequestInit & { headers: Record<string, string> } }));

beforeEach(async () => {
  vi.resetModules();
  ({ ApiError } = await import("@/api/errors"));
  ({ buildUrl, http, httpData, onUnauthenticated, ensureCsrfCookie } = await import("@/api/http/client"));
  vi.stubEnv("VITE_API_URL", "https://api.test");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  document.cookie = "XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("buildUrl", () => {
  it("targets /api/v1 on the configured origin and serialises queries", () => {
    expect(buildUrl("/events", { status: "live", limit: 5, skip: undefined, none: null, ids: ["a", "b"] }))
      .toBe("https://api.test/api/v1/events?status=live&limit=5&ids%5B%5D=a&ids%5B%5D=b");
    expect(buildUrl("events")).toBe("https://api.test/api/v1/events");
  });
});

describe("http", () => {
  it("sends credentials and JSON headers on reads, without needing a CSRF cookie", async () => {
    fetchMock.mockResolvedValue(json(200, { data: [1] }));
    expect(await http("/events")).toEqual({ data: [1] });
    const [c] = calls();
    expect(c.url).toBe("https://api.test/api/v1/events");
    expect(c.init.credentials).toBe("include");
    expect(c.init.headers.Accept).toBe("application/json");
    expect(c.init.headers["X-XSRF-TOKEN"]).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("fetches the CSRF cookie once, then sends the token on state-changing requests", async () => {
    document.cookie = "XSRF-TOKEN=abc%3D";
    fetchMock.mockImplementation(async (url: string) => (String(url).endsWith("/sanctum/csrf-cookie") ? new Response(null, { status: 204 }) : json(200, { ok: true })));
    await http("/auth/login", { method: "POST", body: { email: "a@b.co", password: "x" } });
    await http("/me/profile", { method: "PATCH", body: { username: "Ada" } });
    const urls = calls().map((c) => c.url);
    expect(urls.filter((u) => u.endsWith("/sanctum/csrf-cookie"))).toHaveLength(1); // once, shared by both requests
    const post = calls().find((c) => c.url.endsWith("/auth/login"))!;
    expect(post.init.headers["X-XSRF-TOKEN"]).toBe("abc="); // URL-decoded
    expect(post.init.headers["Content-Type"]).toBe("application/json");
    expect(post.init.body).toBe(JSON.stringify({ email: "a@b.co", password: "x" }));
  });
  it("maps Laravel validation errors to ApiError with field messages", async () => {
    fetchMock.mockResolvedValue(json(422, { message: "The email field is required.", errors: { email: ["The email field is required."] } }));
    const err = await http("/events").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ message: "The email field is required.", status: 422, code: "HTTP_422", fieldErrors: { email: ["The email field is required."] } });
  });
  it("uses a readable message when the server sends none, and keeps an explicit error code", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 403 }));
    expect(await http("/x").catch((e) => e)).toMatchObject({ message: "You do not have permission to do that.", status: 403 });
    fetchMock.mockResolvedValueOnce(json(409, { message: "Result already recorded", code: "RESULT_LOCKED" }));
    expect(await http("/x").catch((e) => e)).toMatchObject({ code: "RESULT_LOCKED", status: 409 });
  });
  it("notifies listeners on 401, except for a failed login", async () => {
    const seen = vi.fn(); const off = onUnauthenticated(seen);
    fetchMock.mockResolvedValue(json(401, { message: "Unauthenticated." }));
    await http("/me").catch(() => undefined);
    expect(seen).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementation(async (url: string) => (String(url).endsWith("csrf-cookie") ? new Response(null, { status: 204 }) : json(401, { message: "Invalid credentials" })));
    await http("/auth/login", { method: "POST", body: {} }).catch(() => undefined);
    expect(seen).toHaveBeenCalledTimes(1); // a wrong password is not a "session expired"
    off();
  });
  it("retries once with a fresh CSRF token after a 419", async () => {
    let posts = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith("csrf-cookie")) return new Response(null, { status: 204 });
      posts += 1;
      return posts === 1 ? json(419, { message: "CSRF token mismatch." }) : json(200, { data: "ok" });
    });
    expect(await httpData("/events", { method: "POST", body: {} })).toBe("ok");
    expect(posts).toBe(2);
  });
  it("does not retry a second 419", async () => {
    fetchMock.mockImplementation(async (url: string) => (String(url).endsWith("csrf-cookie") ? new Response(null, { status: 204 }) : json(419, {})));
    expect(await http("/events", { method: "POST", body: {} }).catch((e) => e)).toMatchObject({ status: 419 });
  });
  it("returns undefined for 204 and unwraps {data}", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await http("/events/1", { method: "GET" })).toBeUndefined();
    fetchMock.mockResolvedValueOnce(json(200, { data: { id: "1" }, meta: {} }));
    expect(await httpData("/events/1")).toEqual({ id: "1" });
  });
  it("reports network failures as ApiError with a plain message", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await http("/events").catch((e) => e)).toMatchObject({ code: "NETWORK", message: "Network error. Check your connection." });
  });
  it("fails clearly when the CSRF cookie cannot be obtained, and tries again next time", async () => {
    fetchMock.mockResolvedValue(new Response("no", { status: 500 }));
    expect(await http("/events", { method: "POST", body: {} }).catch((e) => e)).toMatchObject({ code: "CSRF_COOKIE", status: 500 });
    fetchMock.mockImplementation(async (url: string) => (String(url).endsWith("csrf-cookie") ? new Response(null, { status: 204 }) : json(200, { data: 1 })));
    expect(await httpData("/events", { method: "POST", body: {} })).toBe(1); // the failure was not cached
  });
  it("reports a network failure while fetching the CSRF cookie", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await ensureCsrfCookie(true).catch((e) => e)).toMatchObject({ code: "NETWORK" });
  });
});

describe("apiBaseUrl", () => {
  it("prefers the runtime config over the build-time value and trims trailing slashes", async () => {
    const { apiBaseUrl } = await import("@/api/http/client");
    vi.stubEnv("VITE_API_URL", "https://build.example");
    expect(apiBaseUrl()).toBe("https://build.example");
    (window as unknown as { __SPORTIFIED__?: unknown }).__SPORTIFIED__ = { apiUrl: "https://runtime.example/" };
    expect(apiBaseUrl()).toBe("https://runtime.example");
    delete (window as unknown as { __SPORTIFIED__?: unknown }).__SPORTIFIED__;
  });
  it("supports same-origin mode for hosts that proxy the API", async () => {
    const { apiBaseUrl } = await import("@/api/http/client");
    (window as unknown as { __SPORTIFIED__?: unknown }).__SPORTIFIED__ = { apiUrl: "same-origin" };
    expect(apiBaseUrl()).toBe(window.location.origin);
    delete (window as unknown as { __SPORTIFIED__?: unknown }).__SPORTIFIED__;
  });
  it("refuses to guess an address in production", async () => {
    const { apiBaseUrl } = await import("@/api/http/client");
    vi.stubEnv("VITE_API_URL", "");
    vi.stubEnv("DEV", false);
    expect(() => apiBaseUrl()).toThrow(/not configured/i);
  });
});
