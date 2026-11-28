import { ApiError } from "../errors";

// Thin HTTP client for the Laravel backend (Sanctum SPA cookie authentication).
//  - credentials are sent with every request; no token is ever stored in JavaScript-readable storage
//  - state-changing requests carry the CSRF token Laravel sets in the XSRF-TOKEN cookie
//  - Laravel's error shape {message, code?, errors?} is mapped to ApiError, so screens see the same error type as today
//  - a 401 notifies subscribers (the auth module) so every tab can drop its signed-in state

export type Query = Record<string, string | number | boolean | null | undefined | Array<string | number>>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Where the API lives. Resolved at call time: `window.__SPORTIFIED__.apiUrl` (public/config.js, editable after deployment
 * without rebuilding), then VITE_API_URL (build time), then localhost in development only.
 */
export function apiBaseUrl(): string {
  const runtime = typeof window !== "undefined" ? (window as unknown as { __SPORTIFIED__?: { apiUrl?: string } }).__SPORTIFIED__?.apiUrl : undefined;
  const env = (import.meta.env as Record<string, unknown>).VITE_API_URL;
  // "same-origin": the host proxies /api and /sanctum to the API (Netlify rewrites), so cookies stay first-party.
  if (runtime === "same-origin" && typeof window !== "undefined") return window.location.origin;
  const url = String(runtime || env || (import.meta.env.DEV ? "http://localhost:8000" : "")).replace(/\/+$/, "");
  if (!url) throw new ApiError("The app is not configured with an API address. Set apiUrl in config.js.", { code: "not_configured" });
  return url;
}
const baseUrl = apiBaseUrl;
const TIMEOUT_MS = 30_000;
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

type Listener = () => void;
const unauthenticatedListeners = new Set<Listener>();

/** Called whenever the API answers 401 on a request that was not itself a login attempt. Returns an unsubscribe. */
export function onUnauthenticated(listener: Listener): () => void {
  unauthenticatedListeners.add(listener);
  return () => unauthenticatedListeners.delete(listener);
}

export function buildUrl(path: string, query?: Query): string {
  const url = new URL(`${baseUrl()}/api/v1${path.startsWith("/") ? path : `/${path}`}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach((v) => url.searchParams.append(`${key}[]`, String(v)));
    else url.searchParams.set(key, String(value));
  }
  return url.toString();
}

function readCookie(name: string): string | undefined {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
}

let csrfReady: Promise<void> | null = null;

/** Ask Laravel to set the XSRF-TOKEN cookie (once per page load, or again after a 419). */
export function ensureCsrfCookie(force = false): Promise<void> {
  if (force || !csrfReady) {
    csrfReady = fetch(`${baseUrl()}/sanctum/csrf-cookie`, { credentials: "include", headers: { Accept: "application/json" } })
      .then((res) => {
        if (!res.ok) throw new ApiError("Could not start a secure session.", { status: res.status, code: "CSRF_COOKIE" });
      })
      .catch((err) => {
        csrfReady = null;
        throw err instanceof ApiError ? err : new ApiError("Network error. Check your connection.", { code: "NETWORK", cause: err });
      });
  }
  return csrfReady;
}

async function toApiError(res: Response): Promise<ApiError> {
  let body: { message?: unknown; code?: unknown; errors?: unknown } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error body */
  }
  const fieldErrors = body.errors && typeof body.errors === "object" ? (body.errors as Record<string, string[]>) : undefined;
  const fallback: Record<number, string> = {
    401: "You need to sign in.", 403: "You do not have permission to do that.", 404: "Not found.",
    419: "Your session expired. Please try again.", 429: "Too many requests. Please slow down.", 500: "Something went wrong on the server.",
  };
  const message = typeof body.message === "string" && body.message ? body.message : (fallback[res.status] ?? `Request failed (${res.status}).`);
  return new ApiError(message, { status: res.status, code: typeof body.code === "string" ? body.code : `HTTP_${res.status}`, fieldErrors });
}

export async function http<T = unknown>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const method = opts.method ?? "GET";
  if (!SAFE.has(method)) await ensureCsrfCookie();

  const headers: Record<string, string> = { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (!SAFE.has(method)) {
    const token = readCookie("XSRF-TOKEN");
    if (token) headers["X-XSRF-TOKEN"] = token;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  opts.signal?.addEventListener("abort", () => controller.abort(), { once: true });

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method,
      credentials: "include",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    throw new ApiError(
      controller.signal.aborted && !opts.signal?.aborted ? "The request timed out. Try again." : "Network error. Check your connection.",
      { code: controller.signal.aborted ? "TIMEOUT" : "NETWORK", cause: err },
    );
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 419 && !retried) {
    await ensureCsrfCookie(true); // CSRF token rotated or expired: fetch a fresh one and retry once
    return http<T>(path, opts, true);
  }
  if (!res.ok) {
    const error = await toApiError(res);
    if (res.status === 401 && !path.startsWith("/auth/login")) unauthenticatedListeners.forEach((l) => l());
    throw error;
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Laravel API Resources wrap payloads as {data: ...}. */
export async function httpData<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  return (await http<{ data: T }>(path, opts)).data;
}
