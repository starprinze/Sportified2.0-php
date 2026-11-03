import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({
  auth: { value: {} as Record<string, unknown> },
  listManagedEvents: vi.fn(), listScopedEvents: vi.fn(), listFixtureEvents: vi.fn(),
  listEventTeams: vi.fn(), listEventTeamNames: vi.fn(), listEventTeamIds: vi.fn(),
  fetchEventMatches: vi.fn(), fetchLiveControlMatches: vi.fn(), callAdminUsers: vi.fn(),
  fetchManagedStreamsForEvent: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => m.auth.value }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/api/realtime", () => ({ subscribeToChanges: () => () => undefined }));
vi.mock("@/api/events", () => ({
  listManagedEvents: m.listManagedEvents, listScopedEvents: m.listScopedEvents, listFixtureEvents: m.listFixtureEvents,
  createEvent: vi.fn(), updateEvent: vi.fn(), deleteEvent: vi.fn(), setEventStatus: vi.fn(),
}));
vi.mock("@/api/teams", () => ({
  listEventTeams: m.listEventTeams, listEventTeamNames: m.listEventTeamNames, listEventTeamIds: m.listEventTeamIds,
  addTeam: vi.fn(), removeTeam: vi.fn(), updateTeam: vi.fn(), uploadTeamLogo: vi.fn(),
}));
vi.mock("@/api/matches", () => ({
  fetchEventMatches: m.fetchEventMatches, fetchLiveControlMatches: m.fetchLiveControlMatches,
  setMatchSummary: vi.fn(), setPredictionDeadline: vi.fn(), updateMatchScore: vi.fn(), completeMatch: vi.fn(),
}));
vi.mock("@/api/matchActions", () => ({ setMatchStatus: vi.fn() }));
vi.mock("@/api/exports", () => ({ exportEventFile: vi.fn(), downloadExportedFile: vi.fn(), generateMatchSummary: vi.fn() }));
vi.mock("@/api/adminUsers", () => ({ callAdminUsers: m.callAdminUsers }));
vi.mock("@/lib/liveStreams", () => ({ fetchManagedStreamsForEvent: m.fetchManagedStreamsForEvent }));
vi.mock("@/components/MatchTimeline", () => ({ MatchTimeline: () => null }));
vi.mock("@/components/LiveVideoManager", () => ({ LiveVideoManager: () => null }));
vi.mock("@/components/GroupManager", () => ({ GroupManager: () => null }));

import AdminEvents from "@/pages/admin/AdminEvents";
import AdminTeams from "@/pages/admin/AdminTeams";
import AdminFixtures from "@/pages/admin/AdminFixtures";
import AdminUsers from "@/pages/admin/AdminUsers";
import OrgLiveControl from "@/pages/org/OrgLiveControl";

const mount = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);
const ev = { id: "e1", name: "Delta Cup", sport: "Football", start_date: "2026-11-01", end_date: "2026-11-09", status: "ongoing", format: "single_elim" };
const team = { id: "t1", name: "Lions", captain: "Ada", department: "Eng", logo_url: null, roster: null };
const match = { id: "m1", round: 1, match_number: 1, status: "pending", score_a: null, score_b: null, team_a: { id: "t1", name: "Lions" }, team_b: { id: "t2", name: "Eagles" } };
const boom = () => Promise.reject(new Error("boom"));
const never = () => new Promise(() => {});

beforeEach(() => {
  for (const f of Object.values(m)) if (typeof f === "function" && "mockReset" in f) (f as ReturnType<typeof vi.fn>).mockReset();
  m.auth.value = { isSuperAdmin: false, managedOrgId: "o1", orgRole: "owner", loading: false, user: { id: "u1" } };
  m.fetchManagedStreamsForEvent.mockResolvedValue([]);
  m.listEventTeamNames.mockResolvedValue([]); m.listEventTeams.mockResolvedValue([]);
});
afterEach(cleanup);

describe("AdminEvents", () => {
  it("shows loading, then the events", async () => {
    m.listManagedEvents.mockImplementationOnce(never);
    mount(<AdminEvents />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading events/i);
    cleanup();
    m.listManagedEvents.mockResolvedValue([ev]);
    mount(<AdminEvents />);
    expect(await screen.findByRole("heading", { name: "Delta Cup" })).toBeInTheDocument();
    expect(m.listManagedEvents).toHaveBeenLastCalledWith("o1"); // organizers are scoped to their organization
  });
  it("super admins are not scoped", async () => {
    m.auth.value = { ...m.auth.value, isSuperAdmin: true };
    m.listManagedEvents.mockResolvedValue([]);
    mount(<AdminEvents />);
    await screen.findByText("No events yet");
    expect(m.listManagedEvents).toHaveBeenLastCalledWith(null);
  });
  it("reports a failure with retry (not an empty list) and recovers", async () => {
    m.listManagedEvents.mockImplementationOnce(boom).mockResolvedValue([ev]);
    mount(<AdminEvents />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load events/i);
    expect(screen.queryByText("No events yet")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { name: "Delta Cup" })).toBeInTheDocument();
  });
  it("has an empty state with a create action", async () => {
    m.listManagedEvents.mockResolvedValue([]);
    mount(<AdminEvents />);
    expect(await screen.findByText("No events yet")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /new event/i }).length).toBeGreaterThan(0);
  });
  it("an organizer without an organization sees an empty state and no query", async () => {
    m.auth.value = { ...m.auth.value, managedOrgId: null };
    mount(<AdminEvents />);
    expect(await screen.findByText("No events yet")).toBeInTheDocument();
    expect(m.listManagedEvents).not.toHaveBeenCalled();
  });
  it("only super admins can delete permanently", async () => {
    m.listManagedEvents.mockResolvedValue([ev]);
    mount(<AdminEvents />);
    await screen.findByRole("heading", { name: "Delta Cup" });
    expect(screen.queryByRole("button", { name: /delete .* permanently/i })).toBeNull();
    cleanup();
    m.auth.value = { ...m.auth.value, isSuperAdmin: true };
    mount(<AdminEvents />);
    expect(await screen.findByRole("button", { name: /delete delta cup permanently/i })).toBeInTheDocument();
  });
});

describe("AdminTeams", () => {
  it("event list failure shows retry; no events asks to create one", async () => {
    m.listScopedEvents.mockImplementationOnce(boom).mockResolvedValue([]);
    mount(<AdminTeams />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load events/i);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Create an event first")).toBeInTheDocument();
  });
  it("team list failure and empty states are distinct", async () => {
    m.listScopedEvents.mockResolvedValue([{ id: "e1", name: "Delta Cup" }]);
    m.listEventTeams.mockImplementationOnce(boom).mockResolvedValueOnce([]).mockResolvedValue([team]);
    mount(<AdminTeams />);
    expect(await screen.findByText(/could not load teams/i)).toBeInTheDocument();
    expect(screen.queryByText("No teams yet")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("No teams yet")).toBeInTheDocument();
  });
  it("lists registered teams with accessible actions", async () => {
    m.listScopedEvents.mockResolvedValue([{ id: "e1", name: "Delta Cup" }]);
    m.listEventTeams.mockResolvedValue([team]);
    mount(<AdminTeams />);
    expect(await screen.findByText("Lions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /edit lions/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /remove lions/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view lions public profile/i })).toHaveAttribute("href", "/teams/t1");
    expect(m.listEventTeams).toHaveBeenCalledWith("e1");
  });
});

describe("AdminFixtures", () => {
  it("reports an events failure with retry", async () => {
    m.listFixtureEvents.mockImplementationOnce(boom).mockResolvedValue([]);
    mount(<AdminFixtures />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load events/i);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Create an event first")).toBeInTheDocument();
  });
  it("distinguishes a fixtures failure from no fixtures", async () => {
    m.listFixtureEvents.mockResolvedValue([{ id: "e1", name: "Delta Cup", format: "single_elim", sport: "Football" }]);
    m.fetchEventMatches.mockImplementationOnce(boom).mockResolvedValue([]);
    mount(<AdminFixtures />);
    expect(await screen.findByText(/could not load fixtures/i)).toBeInTheDocument();
    expect(screen.queryByText("No fixtures yet")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("No fixtures yet")).toBeInTheDocument();
  });
  it("offers generate, export and reset only when there is something to act on", async () => {
    m.listFixtureEvents.mockResolvedValue([{ id: "e1", name: "Delta Cup", format: "single_elim", sport: "Football" }]);
    m.fetchEventMatches.mockResolvedValue([]);
    mount(<AdminFixtures />);
    await screen.findByText("No fixtures yet");
    expect(screen.queryByRole("button", { name: /^pdf$/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /reset/i })).toBeNull();
    expect(screen.getAllByRole("button", { name: /generate fixtures/i }).length).toBeGreaterThan(0);
  });
});

describe("OrgLiveControl", () => {
  it("explains when the user has no organization", async () => {
    m.auth.value = { ...m.auth.value, managedOrgId: null };
    mount(<OrgLiveControl />);
    expect(await screen.findByText("No organization yet")).toBeInTheDocument();
    expect(m.listScopedEvents).not.toHaveBeenCalled();
  });
  it("reports an events failure with retry", async () => {
    m.listScopedEvents.mockImplementationOnce(boom).mockResolvedValue([]);
    mount(<OrgLiveControl />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load events/i);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Create an event first")).toBeInTheDocument();
  });
  it("distinguishes a matches failure from no matches, and sections by state", async () => {
    m.listScopedEvents.mockResolvedValue([{ id: "e1", name: "Delta Cup", sport: "Football" }]);
    m.fetchLiveControlMatches.mockImplementationOnce(boom).mockResolvedValue([match, { ...match, id: "m2", status: "live", score_a: 1, score_b: 0 }]);
    mount(<OrgLiveControl />);
    expect(await screen.findByText(/could not load matches/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { name: /live now/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /ready to start/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /go live: lions vs eagles/i })).toBeInTheDocument();
  });
  it("has an empty state when the event has no matches", async () => {
    m.listScopedEvents.mockResolvedValue([{ id: "e1", name: "Delta Cup" }]);
    m.fetchLiveControlMatches.mockResolvedValue([]);
    mount(<OrgLiveControl />);
    expect(await screen.findByText("No matches yet")).toBeInTheDocument();
  });
});

describe("AdminUsers", () => {
  beforeEach(() => { m.auth.value = { isSuperAdmin: true, user: { id: "u-admin" }, loading: false }; });
  it("shows loading, then a failure with retry (not an empty table)", async () => {
    m.callAdminUsers.mockImplementation((p: { action: string }) => (p.action === "list" ? boom() : Promise.resolve({})));
    mount(<AdminUsers />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load users/i);
    expect(screen.queryByText("No users yet")).toBeNull();
    m.callAdminUsers.mockResolvedValue({ users: [], organizations: [] });
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("No users yet")).toBeInTheDocument();
  });
  it("lists users in a keyboard-reachable scroll region with named controls", async () => {
    m.callAdminUsers.mockResolvedValue({
      users: [{ id: "u1", email: "ada@example.com", name: "Ada", created_at: "2026-01-01", last_sign_in_at: null, disabled: false, roles: ["admin"], memberships: [] }],
      organizations: [],
    });
    mount(<AdminUsers />);
    expect(await screen.findByText("ada@example.com")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Users" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("button", { name: /actions for ada@example.com/i })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /select ada@example.com/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/search users by name or email/i)).toBeInTheDocument();
  });
});
