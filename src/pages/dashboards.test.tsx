import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  auth: { value: {} as Record<string, unknown> },
  organizer: vi.fn(),
  platform: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => h.auth.value }));
vi.mock("@/api/dashboards", () => ({ fetchOrganizerOverview: h.organizer, fetchPlatformOverview: h.platform }));
vi.mock("@/components/CreateOrganization", () => ({ default: () => <div>create-organization-form</div> }));

import OrgDashboard from "@/pages/org/OrgDashboard";
import SuperAdminDashboard from "@/pages/super-admin/SuperAdminDashboard";

const live = { id: "m1", eventId: "e1", eventName: "Inter-Faculty Cup", round: 3, teamA: "Lions", teamB: "Eagles", scoreA: 2, scoreB: 1, scheduledAt: null };
const next = { id: "m2", eventId: "e1", eventName: "Inter-Faculty Cup", round: 4, teamA: "Hawks", teamB: "Bulls", scoreA: null, scoreB: null, scheduledAt: "2026-12-01T10:00:00Z" };
const overview = (over: Record<string, unknown> = {}) => ({
  org: { id: "o1", name: "Delta Sports Club", slug: "delta", description: "Weekend leagues" },
  counts: { events: 2, teams: 14, live: 1, predictionsToday: 9 },
  activity: [{ id: "n1", title: "Match result recorded", body: "Lions beat Eagles 2-1", created_at: new Date().toISOString() }],
  liveMatches: [live], upcomingMatches: [next], ...over,
});
const asOrganizer = (extra: Record<string, unknown> = {}) => {
  h.auth.value = { user: { id: "u1" }, managedOrgId: "o1", isSuperAdmin: false, orgRole: "owner", loading: false, ...extra };
};
const mount = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

beforeEach(() => { h.organizer.mockReset(); h.platform.mockReset(); asOrganizer(); });
afterEach(cleanup);

describe("Organizer dashboard", () => {
  it("shows the organization, role, live scores, stats, up-next and activity", async () => {
    h.organizer.mockResolvedValue(overview());
    mount(<OrgDashboard />);
    expect(await screen.findByRole("heading", { level: 1, name: "Delta Sports Club" })).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
    const plates = screen.getAllByTestId("score-plate");
    expect(plates).toHaveLength(2); // one live, one upcoming
    expect(within(plates[0]).getByText("Lions")).toBeInTheDocument();
    expect(within(plates[0]).getByText(/Inter-Faculty Cup · Round 3/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Registered teams/ })).toHaveAttribute("href", "/organizer/teams");
    expect(screen.getByText("Lions beat Eagles 2-1")).toBeInTheDocument();
    expect(h.organizer).toHaveBeenCalledWith("o1");
  });
  it("says so when nothing is live and offers live control", async () => {
    h.organizer.mockResolvedValue(overview({ liveMatches: [], counts: { events: 2, teams: 14, live: 0, predictionsToday: 0 } }));
    mount(<OrgDashboard />);
    expect(await screen.findByText(/No matches are live/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open live control" })).toHaveAttribute("href", "/organizer/live");
    expect(screen.queryByTestId("live-badge")).toBeNull();
  });
  it("shows empty states for a brand-new organization", async () => {
    h.organizer.mockResolvedValue(overview({ liveMatches: [], upcomingMatches: [], activity: [], counts: { events: 0, teams: 0, live: 0, predictionsToday: 0 } }));
    mount(<OrgDashboard />);
    expect(await screen.findByText("No scheduled matches")).toBeInTheDocument();
    expect(screen.getByText("No activity yet")).toBeInTheDocument();
  });
  it("shows a plain-language error and retries", async () => {
    h.organizer.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(overview());
    mount(<OrgDashboard />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load your dashboard");
    expect(alert).not.toHaveTextContent("boom"); // raw errors are never shown
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Delta Sports Club" })).toBeInTheDocument();
  });
  it("sends a new user with no organization to onboarding without querying", async () => {
    asOrganizer({ managedOrgId: null, orgRole: null });
    mount(<OrgDashboard />);
    expect(await screen.findByText("create-organization-form")).toBeInTheDocument();
    expect(h.organizer).not.toHaveBeenCalled();
  });
  it("points a super admin with no organization to platform control", async () => {
    asOrganizer({ managedOrgId: null, orgRole: null, isSuperAdmin: true });
    mount(<OrgDashboard />);
    expect(await screen.findByRole("link", { name: "Open platform control" })).toHaveAttribute("href", "/super-admin");
  });
  it("shows a loading state while auth resolves", () => {
    asOrganizer({ loading: true });
    mount(<OrgDashboard />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});

const platform = (over: Record<string, unknown> = {}) => ({
  organizations: 5, events: 12, users: 340, liveMatches: 2, predictionsToday: 40, totalPredictions: 900, mediaItems: 10,
  activity: [], liveNow: [live], ...over,
});

describe("Super Admin dashboard", () => {
  it("shows every platform metric grouped, with live scores", async () => {
    h.platform.mockResolvedValue(platform());
    mount(<SuperAdminDashboard />);
    expect(await screen.findByRole("heading", { level: 1, name: "Platform overview" })).toBeInTheDocument();
    for (const g of ["Platform", "Engagement", "Media"]) expect(screen.getByRole("region", { name: g })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Platform" })).getByText("340")).toBeInTheDocument();
    expect(screen.getByText("16.0 MB")).toBeInTheDocument(); // 10 items x 1.6
    expect(screen.getByRole("link", { name: /Organizations/ })).toHaveAttribute("href", "/super-admin/organizations");
    expect(screen.getAllByTestId("score-plate")).toHaveLength(1);
    expect(screen.getByText("2 in play")).toBeInTheDocument();
  });
  it("reports failure and retries", async () => {
    h.platform.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(platform());
    mount(<SuperAdminDashboard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load platform metrics");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Platform overview" })).toBeInTheDocument());
  });
  it("is not a place to link organizers: every shortcut stays inside /super-admin", async () => {
    h.platform.mockResolvedValue(platform());
    mount(<SuperAdminDashboard />);
    await screen.findByRole("heading", { level: 1 });
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs.length).toBeGreaterThan(8);
    expect(hrefs.every((x) => x?.startsWith("/super-admin"))).toBe(true);
  });
});
