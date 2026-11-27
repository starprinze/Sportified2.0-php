import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
const answer = (...responses: Response[]) => {
  const q = [...responses];
  fetchMock.mockImplementation(async (url: RequestInfo | URL) => (String(url).endsWith("/sanctum/csrf-cookie") ? json(204) : (q.shift() ?? json(500, {}))));
};
const calls = () => fetchMock.mock.calls.filter(([u]) => !String(u).endsWith("/csrf-cookie")).map(([u, i]) => ({
  method: (i as RequestInit | undefined)?.method ?? "GET", url: String(u), path: new URL(String(u)).pathname + new URL(String(u)).search,
  body: (i as RequestInit | undefined)?.body, json: typeof (i as RequestInit | undefined)?.body === "string" ? JSON.parse((i as RequestInit).body as string) : undefined,
}));
const access = () => json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o1" } }] } });
const stream = (o: Record<string, unknown> = {}) => ({ id: "s1", match_id: "m1", event_id: "e1", youtube_video_id: "dQw4w9WgXcQ", youtube_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", status: "scheduled", is_enabled: true, updated_at: "2026-01-01T00:00:00.000000Z", ...o });

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("streams (Laravel)", () => {
  it("reads public streams and drops malformed rows", async () => {
    const s = await import("@/api/streams.laravel");
    answer(json(200, { data: [stream(), stream({ id: "bad", youtube_video_id: "<script>" })] }), json(200, { data: [stream()] }));
    expect(await s.fetchPublicStreamsForEvent("e1")).toHaveLength(1);
    expect(await s.fetchPublicStreamsForMatches(["m1"])).toHaveLength(1);
    expect(await s.fetchPublicStreamsForMatches([])).toEqual([]);
    expect(calls()[1].path).toBe("/api/v1/streams?matches=m1");
  });

  it("validates the link before any request and sends the concurrency token", async () => {
    const s = await import("@/api/streams.laravel");
    await expect(s.saveStream({ matchId: "m1", url: "https://evil.com/x", status: "live", isEnabled: true })).rejects.toMatchObject({ code: "invalid" });
    expect(calls()).toHaveLength(0);
    answer(access(), json(200, { data: stream({ status: "live" }) }));
    const saved = await s.saveStream({ matchId: "m1", url: "youtu.be/dQw4w9WgXcQ", status: "live", isEnabled: true, existing: { id: "s1", updated_at: "T0" } });
    expect(saved.status).toBe("live");
    expect(calls()[1]).toMatchObject({ method: "PUT", path: "/api/v1/organisations/o1/matches/m1/stream", json: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", expected: "T0", is_enabled: true } });
  });

  it("maps server refusals to the stream error codes", async () => {
    const s = await import("@/api/streams.laravel");
    answer(access(), json(409, { message: "x", code: "conflict" }), json(403, { message: "x", code: "forbidden" }), json(404, { message: "x", code: "not_found" }));
    const input = { matchId: "m1", url: "youtu.be/dQw4w9WgXcQ", status: "live" as const, isEnabled: true };
    await expect(s.saveStream(input)).rejects.toMatchObject({ code: "conflict" });
    await expect(s.saveStream(input)).rejects.toMatchObject({ code: "permission" });
    await expect(s.removeStream("s1")).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("media (Laravel + Cloudinary)", () => {
  it("uploads with a server signature straight to Cloudinary, then records it", async () => {
    const m = await import("@/api/media.laravel");
    const ticket = { cloud_name: "demo", api_key: "KEY", timestamp: 123, signature: "SIG", folder: "sportified/o1/e1", resource_type: "image" };
    const uploaded = { public_id: "sportified/o1/e1/abc", secure_url: "https://res.cloudinary.com/demo/image/upload/v1/sportified/o1/e1/abc.jpg", width: 800, height: 600 };
    answer(access(), json(200, { data: ticket }), json(200, uploaded), json(201, { data: {} }));
    await m.uploadGalleryItem({ eventId: "e1", file: new Blob(["x"]), contentType: "image/jpeg", extension: "jpg", isVideo: false, width: null, height: null });
    const c = calls();
    expect(c[2].url).toBe("https://api.cloudinary.com/v1_1/demo/image/upload");
    const form = c[2].body as FormData;
    expect([form.get("api_key"), form.get("signature"), form.get("folder")]).toEqual(["KEY", "SIG", "sportified/o1/e1"]);
    expect(form.get("api_secret")).toBeNull(); // the secret is never in the browser
    expect(c[3]).toMatchObject({ method: "POST", path: "/api/v1/organisations/o1/events/e1/media", json: { kind: "image", public_id: uploaded.public_id, thumbnail_url: expect.stringContaining("/upload/c_fill,w_400,h_400/") } });
  });

  it("does not record anything when Cloudinary refuses the upload", async () => {
    const m = await import("@/api/media.laravel");
    const ticket = { cloud_name: "demo", api_key: "KEY", timestamp: 1, signature: "S", folder: "f", resource_type: "image" };
    answer(access(), json(200, { data: ticket }), json(400, { error: { message: "bad" } }));
    await expect(m.uploadGalleryItem({ eventId: "e1", file: new Blob(["x"]), contentType: "image/jpeg", extension: "jpg", isVideo: false, width: null, height: null })).rejects.toMatchObject({ code: "upload_failed" });
    expect(calls()).toHaveLength(3);
  });

  it("falls back to the public gallery, counts per event and accepts only https thumbnails", async () => {
    const m = await import("@/api/media.laravel");
    answer(json(401, { message: "Unauthenticated.", code: "unauthenticated" }), json(200, { data: [{ id: "i1" }] }), json(200, { data: { e1: 3 } }));
    expect(await m.listEventGallery("e1")).toHaveLength(1);
    expect(await m.countEventMedia("e1")).toBe(3);
    expect(m.galleryThumbnailUrl("https://res.cloudinary.com/x.jpg", "fb")).toBe("https://res.cloudinary.com/x.jpg");
    expect(m.galleryThumbnailUrl("javascript:alert(1)", "fb")).toBe("fb");
    expect(m.galleryThumbnailUrl(null, "fb")).toBe("fb");
  });
});
