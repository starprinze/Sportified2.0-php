import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { Providers, guest, superAdmin, type AuthState } from "@/test/navHarness";

const auth = vi.hoisted(() => ({ value: null as unknown as AuthState }));
const api = vi.hoisted(() => ({
  home: null as null | Record<string, unknown>, homeFails: false,
  event: null as unknown, eventFails: false, gallery: [] as unknown[], galleryMode: "ok" as "ok" | "fail" | "pending",
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));
vi.mock("@/api/realtime", () => ({ subscribeToChanges: () => () => undefined }));
vi.mock("@/api/home", () => ({
  fetchHomeData: async () => {
    if (api.homeFails) throw new Error("boom");
    return { failed: [], events: [], liveMatches: [], upcomingMatches: [], recentResults: [], topPlayers: [], highlights: [], teams: [], matches: [], ...(api.home ?? {}) };
  },
}));
vi.mock("@/api/events", () => ({
  getEvent: async () => { if (api.eventFails) throw new Error("network"); return api.event; },
  countEventTeams: async () => 0,
}));
vi.mock("@/api/matches", () => ({ fetchEventMatches: async () => [], listLiveMatchIds: async () => [] }));
vi.mock("@/api/streams", async (orig) => ({ ...(await orig<typeof import("@/api/streams")>()), fetchPublicStreamsForEvent: async () => [], fetchPublicStreamsForMatches: async () => [] }));
vi.mock("@/api/media", () => ({
  galleryThumbnailUrl: (u: string | null, f: string) => u ?? f,
  listEventGallery: () => (api.galleryMode === "pending" ? new Promise(() => {}) : api.galleryMode === "fail" ? Promise.reject(new Error("boom")) : Promise.resolve(api.gallery)),
  uploadGalleryItem: vi.fn(), removeGalleryItem: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import Index from "./Index";
import EventBracket from "./EventBracket";
import { EventGallery } from "@/components/EventGallery";

const ev = { id: "e1", name: "Inter-Faculty Cup", sport: "football", start_date: "2026-11-01", end_date: "2026-11-09", status: "ongoing" };
const photo = (i: number) => ({ id: `p${i}`, event_id: "e1", url: `https://cdn/${i}.jpg`, thumbnail_url: null, caption: `Photo ${i}`, width: 1, height: 1, cloudinary_public_id: null, created_at: "2026-11-01", media_type: "image" });
const mountAt = (path: string, el: React.ReactElement, route = "*") => render(<Providers path={path}><Routes><Route path={route} element={el} /></Routes></Providers>);

beforeEach(() => { auth.value = guest(); Object.assign(api, { home: null, homeFails: false, event: null, eventFails: false, gallery: [], galleryMode: "ok" }); localStorage.clear(); });
afterEach(cleanup);

describe("home page: a failed section is reported, never shown as empty", () => {
  it("says the live matches could not be loaded (not 'nothing is live') and recovers on retry", async () => {
    api.home = { failed: ["live"] };
    mountAt("/", <Index />);
    expect(await screen.findByText(/could not load live now/i)).toBeInTheDocument();
    expect(screen.queryByText(/boom/)).toBeNull(); // no raw error text
    api.home = null;
    fireEvent.click(screen.getAllByRole("button", { name: /try again/i })[0]);
    await waitFor(() => expect(screen.queryByText(/could not load live now/i)).toBeNull());
  });
  it("says the tournaments could not be loaded", async () => {
    api.home = { failed: ["events"] };
    mountAt("/", <Index />);
    expect(await screen.findByText(/could not load tournaments/i)).toBeInTheDocument();
    expect(screen.queryByText(/no tournaments yet/i)).toBeNull();
  });
  it("shows a page-level notice when a side section (leaderboard) fails", async () => {
    api.home = { failed: ["leaderboard"] };
    mountAt("/", <Index />);
    expect(await screen.findByText(/some information on this page could not be loaded/i)).toBeInTheDocument();
  });
  it("shows no error when everything loads", async () => {
    api.home = { events: [ev] };
    mountAt("/", <Index />);
    expect(await screen.findByText("Inter-Faculty Cup")).toBeInTheDocument();
    expect(screen.queryByText(/could not load/i)).toBeNull();
    expect(screen.queryByText(/some information on this page/i)).toBeNull();
  });
});

describe("home page ticker", () => {
  it("exposes each live match once: the seamless-loop copy is hidden from assistive tech and the keyboard", async () => {
    const live = { id: "m1", event_id: "e1", match_number: 1, round: 1, status: "live", score_a: 2, score_b: 1, team_a: { name: "Alpha" }, team_b: { name: "Bravo" } };
    api.home = { events: [ev], liveMatches: [live] };
    mountAt("/", <Index />);
    const ticker = await screen.findByRole("region", { name: /live scores ticker/i });
    const all = Array.from(ticker.querySelectorAll("a"));
    expect(all).toHaveLength(2);
    expect(all[0].getAttribute("aria-hidden")).toBeNull();
    expect(all[1].getAttribute("aria-hidden")).toBe("true");
    expect(all[1].getAttribute("tabindex")).toBe("-1");
  });
});

describe("event page: a failed request is not 'event not found'", () => {
  const mount = () => mountAt("/events/e1", <EventBracket />, "/events/:id");
  it("reports a failed load with retry, and recovers", async () => {
    api.eventFails = true;
    mount();
    expect(await screen.findByText(/could not load this event/i)).toBeInTheDocument();
    expect(screen.queryByText(/event not found/i)).toBeNull();
    Object.assign(api, { eventFails: false, event: ev });
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { level: 1, name: "Inter-Faculty Cup" })).toBeInTheDocument();
  });
  it("still says 'not found' when the event genuinely does not exist", async () => {
    api.event = null;
    mount();
    expect(await screen.findByText(/event not found/i)).toBeInTheDocument();
    expect(screen.queryByText(/could not load this event/i)).toBeNull();
  });
});

describe("EventGallery states", () => {
  it("shows a loading skeleton first", () => {
    api.galleryMode = "pending";
    render(<EventGallery eventId="e1" isAdmin={false} />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading gallery/i);
  });
  it("reports a failed first load and recovers on retry", async () => {
    api.galleryMode = "fail";
    render(<EventGallery eventId="e1" isAdmin={false} />);
    expect(await screen.findByText(/could not load the gallery/i)).toBeInTheDocument();
    expect(screen.queryByText(/no media yet/i)).toBeNull();
    Object.assign(api, { galleryMode: "ok", gallery: [photo(1), photo(2)] });
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findAllByRole("img")).toHaveLength(2);
  });
  it("is empty only when there is genuinely no media", async () => {
    render(<EventGallery eventId="e1" isAdmin={false} />);
    expect(await screen.findByText(/no media yet/i)).toBeInTheDocument();
    expect(screen.getByText(/check back soon/i)).toBeInTheDocument();
  });
  it("only admins get upload and delete controls", async () => {
    api.gallery = [photo(1)];
    render(<EventGallery eventId="e1" isAdmin={false} />);
    await screen.findByRole("img");
    expect(screen.queryByRole("button", { name: /upload media/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /delete this item/i })).toBeNull();
    cleanup();
    auth.value = superAdmin();
    render(<EventGallery eventId="e1" isAdmin />);
    await screen.findByRole("img");
    expect(screen.getByRole("button", { name: /upload media/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /delete this item/i })).toBeInTheDocument();
  });
  it("gives every photo an accessible name", async () => {
    api.gallery = [photo(1)];
    render(<EventGallery eventId="e1" isAdmin={false} />);
    expect(await screen.findByRole("button", { name: "Photo 1" })).toBeInTheDocument();
  });
});
