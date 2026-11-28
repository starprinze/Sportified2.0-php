import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { Providers, guest, organizer, type AuthState } from "@/test/navHarness";
const auth = vi.hoisted(() => ({ value: null as unknown as AuthState }));
const api = vi.hoisted(() => ({
  events: [] as unknown[], eventsError: false, matches: [] as unknown[], matchesError: false, home: null as null | Record<string, unknown>,
  requestPasswordReset: vi.fn(async () => undefined),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));
vi.mock("@/api/events", () => ({ listActiveEvents: async () => { if (api.eventsError) throw new Error("boom"); return api.events; } }));
vi.mock("@/api/matches", () => ({ listPublicMatches: async () => { if (api.matchesError) throw new Error("boom"); return api.matches; }, listLiveMatchIds: async () => [] }));
vi.mock("@/api/realtime", () => ({ subscribeToChanges: () => () => undefined }));
vi.mock("@/api/streams", async (orig) => ({ ...(await orig<typeof import("@/api/streams")>()), fetchPublicStreamsForMatches: async () => [] }));
vi.mock("@/api/media", () => ({ galleryThumbnailUrl: (u: string | null, f: string) => u ?? f }));
vi.mock("@/api/auth", () => ({ requestPasswordReset: api.requestPasswordReset }));
vi.mock("@/api/home", () => ({
  fetchHomeData: async () => ({ failed: [], events: [], liveMatches: [], upcomingMatches: [], recentResults: [], topPlayers: [], highlights: [], teams: [], matches: [], ...(api.home ?? {}) }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import Events from "./Events";
import Matches from "./Matches";
import Index from "./Index";
import About from "./About";
import NotFound from "./NotFound";
import ForgotPassword from "./ForgotPassword";

const mount = (el: React.ReactElement, path = "/") => render(<Providers path={path}><Routes><Route path="*" element={el} /></Routes></Providers>);
const ev = { id: "e1", name: "Inter-Faculty Cup", sport: "football", start_date: "2026-11-01", end_date: "2026-11-09", status: "ongoing" };
const mrow = (id: string, status: string) => ({ id, event_id: "e1", round: 1, match_number: 1, status, score_a: 1, score_b: 0, prediction_deadline: null, team_a: { name: "Alpha" }, team_b: { name: "Bravo" } });

beforeEach(() => { auth.value = guest(); Object.assign(api, { events: [], eventsError: false, matches: [], matchesError: false, home: null }); api.requestPasswordReset.mockClear(); localStorage.clear(); });
afterEach(cleanup);

describe("Events", () => {
  it("lists tournaments under a display-face heading", async () => {
    api.events = [ev];
    mount(<Events />);
    expect(await screen.findByText("Inter-Faculty Cup")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Tournaments" }).className).toMatch(/font-headline/);
  });
  it("shows a real error state and recovers on retry", async () => {
    api.eventsError = true;
    mount(<Events />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't be loaded/i);
    expect(screen.queryByText(/boom/)).toBeNull(); // no raw error text
    Object.assign(api, { eventsError: false, events: [ev] });
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Inter-Faculty Cup")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("shows an empty state when nothing matches", async () => {
    mount(<Events />); expect(await screen.findByText(/no tournaments found/i)).toBeInTheDocument();
  });
});

describe("Matches (/live)", () => {
  it("renders each match as a score plate linking to its tournament", async () => {
    api.matches = [mrow("a", "live"), mrow("b", "pending"), mrow("c", "completed")];
    mount(<Matches />);
    await waitFor(() => expect(screen.getAllByTestId("score-plate")).toHaveLength(3));
    for (const a of screen.getAllByRole("link").filter((l) => l.getAttribute("href")?.startsWith("/events/"))) expect(a).toHaveAttribute("href", "/events/e1");
    expect(screen.getAllByTestId("live-badge")).toHaveLength(1);
  });
  it("shows a polished empty state with no matches, polite per-section text with some, and an error state on failure", async () => {
    mount(<Matches />); expect(await screen.findByText(/no matches yet/i)).toBeInTheDocument(); cleanup();
    api.matches = [mrow("a", "live")];
    mount(<Matches />);
    expect(await screen.findByText("Nothing scheduled yet.")).toBeInTheDocument();
    expect(screen.getByText("No finished matches yet.")).toBeInTheDocument(); cleanup();
    api.matchesError = true;
    mount(<Matches />); expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});

describe("Homepage", () => {
  it("leads with the approved headline and both calls to action inside a dark feature band", async () => {
    mount(<Index />);
    const h1 = await screen.findByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent(/Run\.\s*Compete\.\s*Follow\.\s*Predict\./);
    expect(h1.closest("section")!.className).toMatch(/\bdark\b/);
    expect(screen.getByRole("link", { name: /explore tournaments/i })).toHaveAttribute("href", "/events");
    const create = screen.getAllByRole("link", { name: /create a tournament/i }); // hero + organizer section
    expect(create.length).toBeGreaterThanOrEqual(2);
    for (const a of create) expect(a).toHaveAttribute("href", expect.stringContaining("/login?mode=signup"));
  });
  it("sends organizers straight to their dashboard", async () => {
    auth.value = organizer(); mount(<Index />);
    await screen.findByRole("heading", { level: 1 });
    for (const a of screen.getAllByRole("link", { name: /create a tournament/i })) expect(a).toHaveAttribute("href", "/organizer");
  });
  it("shows the hero score plate only when a match is genuinely live (no placeholder data)", async () => {
    mount(<Index />); await screen.findByRole("heading", { level: 1 });
    const heroLink = () => screen.queryAllByTestId("score-plate").map((p) => p.closest("a")).find((a) => a?.getAttribute("href") === "/events/e1");
    expect(heroLink()).toBeUndefined(); cleanup();
    api.home = { liveMatches: [mrow("a", "live")], events: [ev] };
    mount(<Index />);
    await waitFor(() => expect(heroLink()).toBeTruthy()); // the plate's own text is the link's accessible name
    expect(heroLink()).toHaveAttribute("href", "/events/e1");
  });
  it("uses empty states, not zero-count placeholders, when there is no activity", async () => {
    mount(<Index />); await screen.findByRole("heading", { level: 1 });
    expect(document.body.textContent).not.toMatch(/\b0 fixtures\b/i);
  });
});

describe("About, 404 and auth", () => {
  it("About is multi-sport and carries no campus-only copy or invented statistics", () => {
    mount(<About />);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/Every sport\./); expect(text).toMatch(/professional organisers/i);
    expect(text).not.toMatch(/campus/i);
    expect(text).not.toMatch(/\d+\s*(\+|%|k\b)/);
    expect(screen.getByRole("link", { name: /explore tournaments/i })).toHaveAttribute("href", "/events");
  });
  it("404 offers a way back", () => {
    mount(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to home/i })).toHaveAttribute("href", "/");
  });
  it("forgot-password sits in the auth frame and confirms success without leaking details", async () => {
    mount(<ForgotPassword />, "/forgot-password");
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "fan@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /send/i }));
    await waitFor(() => expect(api.requestPasswordReset).toHaveBeenCalledWith("fan@example.com", expect.stringContaining("/reset-password")));
    expect(await screen.findByRole("heading", { name: /check your email/i })).toBeInTheDocument();
  });
});
