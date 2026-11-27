import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_API_URL", "https://api.test"); fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("exports (Laravel)", () => {
  it("requests the export inside the event's organisation and returns the file", async () => {
    const q = [
      json(200, { data: { is_platform_admin: false, memberships: [{ organisation: { id: "o1" } }] } }),
      json(200, { data: { filename: "cup-csv.csv", mime: "text/csv", data: "QQ==" } }),
    ];
    fetchMock.mockImplementation(async (u: RequestInfo | URL) => (String(u).endsWith("/csrf-cookie") ? json(204) : (q.shift() ?? json(500, {}))));
    const m = await import("@/api/exports.laravel");
    const file = await m.exportEventFile("e1", "csv");
    expect(file.filename).toBe("cup-csv.csv");
    const urls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(urls.at(-1)).toBe("https://api.test/api/v1/organisations/o1/events/e1/export?format=csv");
  });

  it("surfaces a refusal", async () => {
    fetchMock.mockImplementation(async () => json(403, { message: "No.", code: "forbidden" }));
    const m = await import("@/api/exports.laravel");
    await expect(m.exportEventFile("e1", "pdf")).rejects.toBeTruthy();
  });
});
