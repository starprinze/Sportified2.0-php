import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Both modules cache state for the page's lifetime, so each test gets fresh copies.
type Auth = typeof import("@/api/auth.laravel");
let auth: Auth;
let ApiError: typeof import("@/api/errors").ApiError;
let fetchMock: ReturnType<typeof vi.fn>;

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const me = (id = "u1", email = "ada@example.com") => json(200, { data: { id, email } });
const urls = () => fetchMock.mock.calls.map(([u, init]) => `${(init as RequestInit | undefined)?.method ?? "GET"} ${new URL(String(u)).pathname}`);

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("VITE_API_URL", "https://api.test");
  fetchMock = vi.fn(async (url: RequestInfo | URL) => (String(url).endsWith("/sanctum/csrf-cookie") ? json(204) : json(500, {})));
  vi.stubGlobal("fetch", fetchMock);
  auth = await import("@/api/auth.laravel");
  ({ ApiError } = await import("@/api/errors"));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const answer = (...responses: Response[]) => {
  const queue = [...responses];
  fetchMock.mockImplementation(async (url: RequestInfo | URL) => (String(url).endsWith("/sanctum/csrf-cookie") ? json(204) : (queue.shift() ?? json(500, {}))));
};

describe("session", () => {
  it("is signed out when /me answers 401, and asks the server only once", async () => {
    answer(json(401, { message: "Unauthenticated.", code: "unauthenticated" }));
    expect(await auth.getSession()).toBeNull();
    expect(await auth.getSession()).toBeNull();
    expect(urls()).toEqual(["GET /api/v1/me"]);
  });

  it("returns the signed-in user from /me", async () => {
    answer(me());
    expect(await auth.getCurrentUser()).toEqual({ id: "u1", email: "ada@example.com" });
  });

  it("surfaces a server failure instead of pretending to be signed out", async () => {
    answer(json(500, { message: "Server error.", code: "server_error" }));
    await expect(auth.getSession()).rejects.toBeInstanceOf(ApiError);
  });
});

describe("sign in / out", () => {
  it("posts credentials, stores the user and notifies subscribers", async () => {
    answer(me());
    const events: string[] = [];
    auth.onAuthChange((e, s) => events.push(`${e}:${s?.user.id}`));

    await auth.signInWithPassword("ada@example.com", "pw");

    const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/auth/login"))!;
    expect(JSON.parse((call[1] as RequestInit).body as string)).toEqual({ email: "ada@example.com", password: "pw" });
    expect(events).toEqual(["SIGNED_IN:u1"]);
    expect(await auth.getCurrentUser()).toMatchObject({ id: "u1" });
  });

  it("maps a failed login to an ApiError carrying the field message, and stays signed out", async () => {
    answer(json(422, { message: "x", code: "validation_failed", errors: { email: ["These credentials do not match our records."] } }));
    const err = await auth.signInWithPassword("a@b.co", "bad").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.fieldErrors?.email?.[0]).toMatch(/do not match/);
    answer(json(401, {}));
    expect(await auth.getSession()).toBeNull();
  });

  it("signs out and notifies, even if the server already considered us signed out", async () => {
    answer(me(), json(401, { message: "Unauthenticated.", code: "unauthenticated" }));
    await auth.signInWithPassword("ada@example.com", "pw");
    const events: string[] = [];
    auth.onAuthChange((e) => events.push(e));

    await auth.signOut();

    expect(events).toEqual(["SIGNED_OUT"]);
    expect(await auth.getSession()).toBeNull();
  });

  it("drops the session when any later request answers 401 (expired / disabled / signed out elsewhere)", async () => {
    answer(me(), json(401, { message: "Unauthenticated.", code: "unauthenticated" }));
    await auth.signInWithPassword("ada@example.com", "pw");
    const events: string[] = [];
    auth.onAuthChange((e) => events.push(e));

    const { http } = await import("@/api/http/client");
    await http("/me").catch(() => {});

    expect(events).toEqual(["SIGNED_OUT"]);
  });
});

describe("registration and passwords", () => {
  it("register signs the new user in", async () => {
    answer(json(201, { data: { id: "u2", email: "new@example.com" } }));
    await auth.signUp("new@example.com", "long-pass-9", "http://app");
    expect(urls()).toContain("POST /api/v1/auth/register");
    expect(await auth.getCurrentUser()).toMatchObject({ id: "u2" });
  });

  it("sends the reset request and the token reset", async () => {
    answer(json(202, { message: "ok" }), json(200, { message: "ok" }));
    await auth.requestPasswordReset("ada@example.com", "http://app");
    await auth.resetPassword("tok", "ada@example.com", "new-long-pass-1");
    const reset = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/auth/reset-password"))!;
    expect(JSON.parse((reset[1] as RequestInit).body as string)).toEqual({ token: "tok", email: "ada@example.com", password: "new-long-pass-1" });
  });

  it("has no public claim-first-admin", async () => {
    expect(await auth.adminExists()).toBe(true);
    expect(await auth.claimFirstAdmin()).toBe(false);
  });
});

describe("backend selector", () => {
  it("defaults to supabase and switches with VITE_API_BACKEND_AUTH", async () => {
    const { backendFor } = await import("@/api/backend");
    expect(backendFor("auth")).toBe("supabase");
    vi.stubEnv("VITE_API_BACKEND_AUTH", "laravel");
    expect(backendFor("auth")).toBe("laravel");
  });
});
