import { beforeEach, describe, expect, it, vi } from "vitest";

interface Call { table: string; op: string; eq: Record<string, unknown>; ins: Record<string, unknown[]>; payload?: unknown; opts?: unknown; select?: string; order: unknown[][] }
const h = vi.hoisted(() => ({
  calls: [] as Call[],
  resolver: (_c: Call): { data?: unknown; error?: unknown; count?: number } => ({ data: [] }),
  invoke: vi.fn(),
  upload: vi.fn(), remove: vi.fn(), publicUrl: vi.fn(),
  user: { id: "u1" } as { id: string } | null,
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const c: Call = { table, op: "select", eq: {}, ins: {}, order: [] };
    const b: Record<string, unknown> = {};
    const done = () => { h.calls.push(c); return Promise.resolve(h.resolver(c)); };
    for (const m of ["limit", "neq", "gte", "not"]) b[m] = () => b;
    b.select = (cols?: string) => { c.select = cols; return b; };
    b.insert = (p: unknown) => { c.op = "insert"; c.payload = p; return b; };
    b.upsert = (p: unknown, o?: unknown) => { c.op = "upsert"; c.payload = p; c.opts = o; return b; };
    b.update = (p: unknown) => { c.op = "update"; c.payload = p; return b; };
    b.delete = () => { c.op = "delete"; return b; };
    b.eq = (k: string, v: unknown) => { c.eq[k] = v; return b; };
    b.in = (k: string, v: unknown[]) => { c.ins[k] = v; return b; };
    b.order = (...a: unknown[]) => { c.order.push(a); return b; };
    b.maybeSingle = done; b.single = done;
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => done().then(res, rej);
    return b;
  };
  return {
    supabase: {
      from,
      functions: { invoke: h.invoke },
      auth: { getUser: () => Promise.resolve({ data: { user: h.user } }) },
      storage: { from: () => ({ upload: h.upload, remove: h.remove, getPublicUrl: h.publicUrl }) },
    },
  };
});

import { createEvent, deleteEvent, listFixtureEvents, listManagedEvents, listScopedEvents, setEventStatus, updateEvent } from "@/api/events";
import { createOrganization, deleteOrganization, listOrganizationMembers, listOrganizationsWithEventCounts, updateOrganization } from "@/api/organizations";
import { addTeam, listEventTeamIds, removeTeam, updateTeam, uploadTeamLogo } from "@/api/teams";
import { completeMatch, fetchLiveControlMatches, setMatchSummary, setPredictionDeadline, updateMatchScore } from "@/api/matches";
import { listEventGallery, removeGalleryItem, uploadGalleryItem } from "@/api/media";
import { countMediaByEvent, fetchPlatformAnalytics, fetchPredictionActivity } from "@/api/analytics";
import { downloadExportedFile, exportEventFile, generateMatchSummary } from "@/api/exports";
import { callAdminUsers } from "@/api/adminUsers";
import { getPublicSettings, savePublicSettings } from "@/api/settings";
import { deleteAllNotifications, publishNotification } from "@/api/notifications";

const last = () => h.calls[h.calls.length - 1];
beforeEach(() => {
  h.calls = []; h.resolver = () => ({ data: [] }); h.user = { id: "u1" };
  for (const f of [h.invoke, h.upload, h.remove, h.publicUrl]) f.mockReset();
  h.upload.mockResolvedValue({ error: null }); h.remove.mockResolvedValue({ error: null });
  h.publicUrl.mockReturnValue({ data: { publicUrl: "https://cdn/p" } });
});

describe("event management", () => {
  it("scopes the list to an organization only when one is given", async () => {
    await listScopedEvents({ organizationId: "o1", newestFirst: true, includeSport: true });
    expect(last()).toMatchObject({ select: "id,name,sport", eq: { organization_id: "o1" } });
    await listScopedEvents({ organizationId: null });
    expect(last()).toMatchObject({ select: "id,name", eq: {} });
    await listManagedEvents("o2"); expect(last().eq).toEqual({ organization_id: "o2" });
    await listManagedEvents(null); expect(last().eq).toEqual({});
    await listFixtureEvents("o3"); expect(last().select).toBe("id,name,format,sport");
  });
  it("stamps new events with the organization so they stay isolated", async () => {
    await createEvent({ name: "Cup" }, "o1");
    expect(last()).toMatchObject({ op: "insert", payload: { name: "Cup", organization_id: "o1" } });
    await createEvent({ name: "Open" }, null);
    expect(last().payload).toEqual({ name: "Open" });
  });
  it("updates, archives and deletes by id, and reports failures", async () => {
    await updateEvent("e1", { name: "X" }); expect(last()).toMatchObject({ op: "update", eq: { id: "e1" } });
    await setEventStatus("e1", "archived"); expect(last().payload).toEqual({ status: "archived" });
    await deleteEvent("e1"); expect(last()).toMatchObject({ op: "delete", eq: { id: "e1" } });
    h.resolver = () => ({ error: { message: "permission denied" } });
    await expect(deleteEvent("e1")).rejects.toThrow("permission denied");
  });
});

describe("organizations", () => {
  it("counts events per organization", async () => {
    h.resolver = (c) => c.table === "organizations"
      ? { data: [{ id: "o1", name: "A", slug: "a", description: null, created_at: "x" }, { id: "o2", name: "B", slug: "b", description: null, created_at: "x" }] }
      : { data: [{ organization_id: "o1" }, { organization_id: "o1" }, { organization_id: null }] };
    const list = await listOrganizationsWithEventCounts();
    expect(list.map((o) => o.eventCount)).toEqual([2, 0]);
  });
  it("creates an organization owned by the given (or current) user with a unique slug", async () => {
    await createOrganization({ name: "Delta Club!", description: "  d  ", ownerId: "owner9" });
    expect(last().payload).toMatchObject({ name: "Delta Club!", description: "d", owner_id: "owner9" });
    expect((last().payload as { slug: string }).slug).toMatch(/^delta-club-[a-z0-9]{1,4}$/);
    await createOrganization({ name: "###", description: null });
    expect(last().payload).toMatchObject({ owner_id: "u1", description: null });
    expect((last().payload as { slug: string }).slug).toMatch(/^org-/);
  });
  it("edits and deletes", async () => {
    await updateOrganization("o1", { name: " N ", description: "  " });
    expect(last()).toMatchObject({ op: "update", payload: { name: "N", description: null }, eq: { id: "o1" } });
    await deleteOrganization("o1"); expect(last().op).toBe("delete");
  });
  it("lists members with display names", async () => {
    h.resolver = (c) => c.table === "organization_members"
      ? { data: [{ id: "m1", user_id: "u1", role: "staff" }, { id: "m2", user_id: "u2", role: "viewer" }] }
      : { data: [{ user_id: "u1", username: "Ada" }] };
    expect(await listOrganizationMembers("o1")).toEqual([
      { id: "m1", user_id: "u1", role: "staff", username: "Ada" }, { id: "m2", user_id: "u2", role: "viewer", username: null }]);
  });
});

describe("teams, matches and fixtures", () => {
  it("adds, edits and removes teams", async () => {
    await addTeam({ eventId: "e1", name: "Lions", captain: "A", department: "Eng" });
    expect(last().payload).toEqual({ event_id: "e1", name: "Lions", captain: "A", department: "Eng" });
    await updateTeam("t1", { name: "L", captain: "C", department: "D", roster: null, logo_url: null });
    expect(last()).toMatchObject({ op: "update", eq: { id: "t1" } });
    await removeTeam("t1"); expect(last().op).toBe("delete");
    h.resolver = () => ({ data: [{ id: "t1" }, { id: "t2" }] });
    expect(await listEventTeamIds("e1")).toEqual(["t1", "t2"]);
  });
  it("uploads a team logo and returns its public URL", async () => {
    const file = new File(["x"], "Logo.PNG", { type: "image/png" });
    expect(await uploadTeamLogo("t1", file)).toBe("https://cdn/p");
    expect(h.upload.mock.calls[0][0]).toMatch(/^t1\/logo-\d+\.png$/);
    h.upload.mockResolvedValueOnce({ error: { message: "too big" } });
    await expect(uploadTeamLogo("t1", file)).rejects.toThrow("too big");
  });
  it("match writes send exactly what the screens ask for", async () => {
    await updateMatchScore("m1", { score_a: 2, score_b: 1, winner_id: "t1" });
    expect(last()).toMatchObject({ op: "update", payload: { score_a: 2, score_b: 1, winner_id: "t1" } });
    await completeMatch("m1", null); expect(last().payload).toEqual({ status: "completed", winner_id: null });
    await setMatchSummary("m1", null); expect(last().payload).toEqual({ summary: null });
    await setPredictionDeadline("m1", "2026-12-01T10:00:00.000Z"); expect(last().payload).toEqual({ prediction_deadline: "2026-12-01T10:00:00.000Z" });
    await fetchLiveControlMatches("e1"); expect(last().eq).toEqual({ event_id: "e1" });
  });
});

describe("gallery", () => {
  it("uploads the file then records it; a failed upload records nothing", async () => {
    const file = new Blob(["x"], { type: "image/jpeg" });
    await uploadGalleryItem({ eventId: "e1", file, contentType: "image/jpeg", extension: "jpg", isVideo: false, width: 10, height: 20 });
    expect(h.upload.mock.calls[0][0]).toMatch(/^e1\/[0-9a-f-]{36}\.jpg$/);
    expect(h.upload.mock.calls[0][2]).toEqual({ contentType: "image/jpeg", upsert: false });
    expect(last()).toMatchObject({ table: "event_photos", op: "insert", payload: { event_id: "e1", media_type: "image", width: 10, url: "https://cdn/p" } });

    h.calls = []; h.upload.mockResolvedValueOnce({ error: { message: "quota" } });
    await expect(uploadGalleryItem({ eventId: "e1", file, contentType: "video/mp4", extension: "mp4", isVideo: true, width: null, height: null })).rejects.toThrow("quota");
    expect(h.calls).toHaveLength(0);
  });
  it("removes the stored file only when it lives in our bucket, then the record", async () => {
    await removeGalleryItem({ id: "p1", url: "https://x/a.jpg", thumbnail_url: "e1/a.jpg" });
    expect(h.remove).toHaveBeenCalledWith(["e1/a.jpg"]);
    await removeGalleryItem({ id: "p2", url: "https://x/storage/v1/object/public/event-photos/e1/b.mp4", thumbnail_url: null });
    expect(h.remove).toHaveBeenLastCalledWith(["e1/b.mp4"]);
    h.remove.mockClear();
    await removeGalleryItem({ id: "p3", url: "https://res.cloudinary.com/x.jpg", thumbnail_url: "https://res.cloudinary.com/t.jpg" });
    expect(h.remove).not.toHaveBeenCalled();
    expect(last()).toMatchObject({ op: "delete", eq: { id: "p3" } });
    await listEventGallery("e1", 5); expect(last().eq).toEqual({ event_id: "e1" });
  });
});

describe("analytics and exports", () => {
  it("tallies predictions per match and media per event", async () => {
    h.resolver = (c) => c.table === "matches" ? { data: [{ id: "m1" }, { id: "m2" }] } : { data: [{ match_id: "m1" }, { match_id: "m1" }, { match_id: "m2" }] };
    const a = await fetchPredictionActivity(["e1"]);
    expect(a.counts).toEqual({ m1: 2, m2: 1 });
    h.resolver = () => ({ data: [{ event_id: "e1" }, { event_id: "e1" }] });
    expect(await countMediaByEvent(["e1"])).toEqual({ e1: 2 });
    expect(await countMediaByEvent([])).toEqual({});
  });
  it("gathers platform analytics in one call", async () => {
    h.resolver = (c) => ({
      organizations: { data: [{ id: "o", name: "N" }] }, events: { data: [{ organization_id: "o", sport: "football", status: "live" }] },
      predictions: { data: null, count: 9 }, notifications: { data: [{ type: "result" }, { type: null }] },
    } as Record<string, { data: unknown; count?: number }>)[c.table];
    expect(await fetchPlatformAnalytics()).toMatchObject({ predictionCount: 9, notificationTypes: ["result"], organizations: [{ id: "o" }] });
  });
  it("export and summary go through the server functions and surface their errors", async () => {
    h.invoke.mockResolvedValueOnce({ data: { filename: "e.xlsx", mime: "application/x", data: "AA==" }, error: null });
    expect(await exportEventFile("e1", "excel")).toMatchObject({ filename: "e.xlsx" });
    expect(h.invoke).toHaveBeenCalledWith("export-event", { body: { eventId: "e1", format: "excel" } });
    h.invoke.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(exportEventFile("e1", "pdf")).rejects.toThrow("boom");
    h.invoke.mockResolvedValueOnce({ data: { summary: "Great game" }, error: null });
    expect((await generateMatchSummary("m1")).summary).toBe("Great game");
  });
  it("downloadExportedFile triggers a browser download", () => {
    const click = vi.fn();
    const create = vi.spyOn(document, "createElement").mockReturnValue({ click, set href(_v: string) {}, set download(_v: string) {} } as unknown as HTMLAnchorElement);
    (URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn(() => "blob:x");
    (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
    downloadExportedFile({ filename: "a.csv", mime: "text/csv", data: btoa("hi") });
    expect(click).toHaveBeenCalled();
    create.mockRestore();
  });
});

describe("admin users, settings and notifications", () => {
  it("callAdminUsers surfaces both transport errors and errors reported in the response body", async () => {
    h.invoke.mockResolvedValueOnce({ data: { users: [] }, error: null });
    expect(await callAdminUsers({ action: "list" })).toEqual({ users: [] });
    h.invoke.mockResolvedValueOnce({ data: { error: "Forbidden" }, error: null });
    await expect(callAdminUsers({ action: "list" })).rejects.toThrow("Forbidden");
    h.invoke.mockResolvedValueOnce({ data: null, error: { message: "network" } });
    await expect(callAdminUsers({ action: "list" })).rejects.toThrow("network");
  });
  it("settings are read as a key/value map and saved with a timestamp", async () => {
    h.resolver = () => ({ data: [{ key: "cloudinary_cloud_name", value: "demo" }] });
    expect(await getPublicSettings(["cloudinary_cloud_name"])).toEqual({ cloudinary_cloud_name: "demo" });
    await savePublicSettings({ cloudinary_cloud_name: "x", cloudinary_upload_preset: null });
    expect(last()).toMatchObject({ op: "upsert", opts: { onConflict: "key" } });
    expect((last().payload as Array<{ key: string }>).map((r) => r.key)).toEqual(["cloudinary_cloud_name", "cloudinary_upload_preset"]);
  });
  it("publishes announcements and clears them", async () => {
    await publishNotification({ type: "reminder", title: "T", body: null, eventId: "e1" });
    expect(last().payload).toEqual({ type: "reminder", title: "T", body: null, event_id: "e1" });
    await deleteAllNotifications(); expect(last().op).toBe("delete");
  });
});
