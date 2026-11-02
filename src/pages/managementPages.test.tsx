import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({
  auth: { value: {} as Record<string, unknown> },
  getPublicSettings: vi.fn(), savePublicSettings: vi.fn(),
  listOrganizationsWithEventCounts: vi.fn(), getOrganizationProfile: vi.fn(), listOrganizationMembers: vi.fn(),
  updateOrganization: vi.fn(), createOrganization: vi.fn(), deleteOrganization: vi.fn(), changeMemberRole: vi.fn(), removeMember: vi.fn(),
  listRecentNotifications: vi.fn(), publishNotification: vi.fn(), markNotificationsRead: vi.fn(), deleteAllNotifications: vi.fn(),
  listEventOptions: vi.fn(), listScopedEvents: vi.fn(), listEventsForReports: vi.fn(),
  fetchEventLeaderboard: vi.fn(), fetchPredictionActivity: vi.fn(), countMediaByEvent: vi.fn(), fetchPlatformAnalytics: vi.fn(),
  exportEventFile: vi.fn(), downloadExportedFile: vi.fn(), refreshRole: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => m.auth.value }));
vi.mock("@/lib/cloudinary", () => ({ clearCloudinaryConfigCache: vi.fn() }));
vi.mock("@/api/realtime", () => ({ subscribeToChanges: () => () => undefined }));
vi.mock("@/api/settings", () => ({ getPublicSettings: m.getPublicSettings, savePublicSettings: m.savePublicSettings }));
vi.mock("@/api/organizations", () => ({
  listOrganizationsWithEventCounts: m.listOrganizationsWithEventCounts, getOrganizationProfile: m.getOrganizationProfile,
  listOrganizationMembers: m.listOrganizationMembers, updateOrganization: m.updateOrganization, createOrganization: m.createOrganization,
  deleteOrganization: m.deleteOrganization, changeMemberRole: m.changeMemberRole, removeMember: m.removeMember,
}));
vi.mock("@/api/notifications", () => ({
  listRecentNotifications: m.listRecentNotifications, publishNotification: m.publishNotification,
  markNotificationsRead: m.markNotificationsRead, deleteAllNotifications: m.deleteAllNotifications,
}));
vi.mock("@/api/events", () => ({ listEventOptions: m.listEventOptions, listScopedEvents: m.listScopedEvents, listEventsForReports: m.listEventsForReports }));
vi.mock("@/api/predictions", () => ({ fetchEventLeaderboard: m.fetchEventLeaderboard }));
vi.mock("@/api/analytics", () => ({ fetchPredictionActivity: m.fetchPredictionActivity, countMediaByEvent: m.countMediaByEvent, fetchPlatformAnalytics: m.fetchPlatformAnalytics }));
vi.mock("@/api/exports", () => ({ exportEventFile: m.exportEventFile, downloadExportedFile: m.downloadExportedFile }));

import AdminSettings from "@/pages/admin/AdminSettings";
import AdminOrganizations from "@/pages/admin/AdminOrganizations";
import AdminNotifications from "@/pages/admin/AdminNotifications";
import OrgSettings from "@/pages/org/OrgSettings";
import OrgLeaderboard from "@/pages/org/OrgLeaderboard";
import OrgPredictions from "@/pages/org/OrgPredictions";
import OrgGallery from "@/pages/org/OrgGallery";
import SuperAdminAnalytics from "@/pages/super-admin/SuperAdminAnalytics";
import SuperAdminReports from "@/pages/super-admin/SuperAdminReports";

const mount = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);
const h1 = (name: string) => screen.findByRole("heading", { level: 1, name });

beforeEach(() => {
  for (const f of Object.values(m)) if (typeof f === "function" && "mockReset" in f) (f as ReturnType<typeof vi.fn>).mockReset();
  m.auth.value = { isSuperAdmin: true, managedOrgId: "o1", orgRole: "owner", loading: false, refreshRole: m.refreshRole };
  m.refreshRole.mockResolvedValue(undefined);
  m.listScopedEvents.mockResolvedValue([]); m.listEventOptions.mockResolvedValue([]);
});
afterEach(cleanup);

describe("AdminSettings", () => {
  it("loads the saved values and saves trimmed ones", async () => {
    m.getPublicSettings.mockResolvedValue({ cloudinary_cloud_name: "demo", cloudinary_upload_preset: null });
    m.savePublicSettings.mockResolvedValue(undefined);
    mount(<AdminSettings />);
    await h1("Settings");
    const cloud = await screen.findByLabelText("Cloud name");
    expect(cloud).toHaveValue("demo");
    fireEvent.change(cloud, { target: { value: "  acme  " } });
    fireEvent.change(screen.getByLabelText("Unsigned upload preset"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(m.savePublicSettings).toHaveBeenCalledWith({ cloudinary_cloud_name: "acme", cloudinary_upload_preset: null }));
  });
});

describe("AdminOrganizations", () => {
  it("lists organizations with event counts", async () => {
    m.listOrganizationsWithEventCounts.mockResolvedValue([
      { id: "o1", name: "Delta Club", slug: "delta", description: "Leagues", created_at: "x", eventCount: 3 },
      { id: "o2", name: "Uni Sports", slug: "uni", description: null, created_at: "x", eventCount: 1 },
    ]);
    mount(<AdminOrganizations />);
    expect(await screen.findByRole("heading", { name: "Delta Club" })).toBeInTheDocument();
    expect(screen.getByText("3 events")).toBeInTheDocument();
    expect(screen.getByText("1 event")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete Uni Sports" })).toBeInTheDocument();
  });
  it("shows an empty state with a create action", async () => {
    m.listOrganizationsWithEventCounts.mockResolvedValue([]);
    mount(<AdminOrganizations />);
    expect(await screen.findByText("No organizations yet")).toBeInTheDocument();
  });
});

describe("AdminNotifications", () => {
  const items = [
    { id: "n1", type: "result", title: "Lions won", body: "2-1", event_id: "e1", match_id: null, team_id: null, read_at: null, created_at: new Date().toISOString() },
    { id: "n2", type: "announcement", title: "Finals Saturday", body: null, event_id: null, match_id: null, team_id: null, read_at: "2026-01-01", created_at: new Date().toISOString() },
  ];
  it("lists notifications, filters to unread, and marks all read", async () => {
    m.listRecentNotifications.mockResolvedValue(items); m.markNotificationsRead.mockResolvedValue(undefined);
    mount(<AdminNotifications />);
    await h1("Notifications");
    expect(await screen.findByText("Lions won")).toBeInTheDocument();
    expect(screen.getByText("Finals Saturday")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Unread" }));
    expect(screen.queryByText("Finals Saturday")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Mark all read/ }));
    await waitFor(() => expect(m.markNotificationsRead).toHaveBeenCalledWith(["n1"]));
  });
  it("requires a title before publishing, then publishes", async () => {
    m.listRecentNotifications.mockResolvedValue([]); m.publishNotification.mockResolvedValue(undefined);
    mount(<AdminNotifications />);
    await h1("Notifications");
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(m.publishNotification).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: " Kickoff at 3 " } });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(m.publishNotification).toHaveBeenCalledWith({ type: "announcement", title: "Kickoff at 3", body: null, eventId: null }));
  });
});

describe("OrgSettings", () => {
  it("only the owner can edit; members are listed", async () => {
    m.getOrganizationProfile.mockResolvedValue({ name: "Delta Club", description: "d", slug: "delta" });
    m.listOrganizationMembers.mockResolvedValue([{ id: "m1", user_id: "u1", role: "staff", username: "Ada" }]);
    m.auth.value = { ...m.auth.value, isSuperAdmin: false, orgRole: "staff" };
    mount(<OrgSettings />);
    await h1("Settings");
    expect(await screen.findByLabelText("Name")).toBeDisabled();
    expect(screen.getByText(/Only the organization owner/)).toBeInTheDocument();
    expect(await screen.findByText("Ada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove Ada/ })).toBeNull(); // staff cannot manage members
  });
  it("an owner saves changes through the API", async () => {
    m.getOrganizationProfile.mockResolvedValue({ name: "Delta Club", description: null, slug: "delta" });
    m.listOrganizationMembers.mockResolvedValue([]); m.updateOrganization.mockResolvedValue(undefined);
    mount(<OrgSettings />);
    const name = await screen.findByLabelText("Name");
    fireEvent.change(name, { target: { value: "Delta FC" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(m.updateOrganization).toHaveBeenCalledWith("o1", { name: "Delta FC", description: "" }));
    expect(m.refreshRole).toHaveBeenCalled();
  });
});

describe("OrgLeaderboard / OrgPredictions / OrgGallery", () => {
  it("leaderboard loads the first event's rankings", async () => {
    m.listScopedEvents.mockResolvedValue([{ id: "e1", name: "Cup" }]);
    m.fetchEventLeaderboard.mockResolvedValue([
      { user_id: "a", username: "Ada", total_points: 30, correct_predictions: 3 },
      { user_id: "b", username: "Bo", total_points: 20, correct_predictions: 2 },
    ]);
    mount(<OrgLeaderboard />);
    await h1("Leaderboard");
    expect(await screen.findByText("Ada")).toBeInTheDocument();
    expect(m.fetchEventLeaderboard).toHaveBeenCalledWith("e1");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByLabelText("First place")).toBeInTheDocument();
  });
  it("leaderboard asks an organizer without an organization for nothing", async () => {
    m.auth.value = { isSuperAdmin: false, managedOrgId: null, loading: false };
    mount(<OrgLeaderboard />);
    await h1("Leaderboard");
    expect(m.listScopedEvents).not.toHaveBeenCalled();
  });
  it("predictions shows the most popular matches and the total", async () => {
    m.listScopedEvents.mockResolvedValue([{ id: "e1", name: "Cup" }]);
    m.fetchPredictionActivity.mockResolvedValue({
      matches: [{ id: "m1", round: 1, match_number: 1, status: "pending", event_id: "e1" }, { id: "m2", round: 1, match_number: 2, status: "live", event_id: "e1" }],
      counts: { m1: 2, m2: 5 },
    });
    mount(<OrgPredictions />);
    await h1("Predictions");
    const rows = await screen.findAllByRole("listitem");
    expect(within(rows[0]).getByText("Match 2", { exact: false })).toBeInTheDocument(); // 5 predictions first
    expect(screen.getByText("7")).toBeInTheDocument();
  });
  it("gallery counts media per event", async () => {
    m.listScopedEvents.mockResolvedValue([{ id: "e1", name: "Cup" }]); m.countMediaByEvent.mockResolvedValue({ e1: 4 });
    mount(<OrgGallery />);
    expect(await screen.findByRole("link", { name: /Cup/ })).toHaveAttribute("href", "/events/e1");
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});

describe("Super Admin analytics and reports", () => {
  it("analytics tallies events, sports and notifications", async () => {
    m.fetchPlatformAnalytics.mockResolvedValue({
      organizations: [{ id: "o1", name: "Delta" }, { id: "o2", name: "Uni" }],
      events: [{ organization_id: "o1", sport: "football", status: "completed" }, { organization_id: "o1", sport: "football", status: "upcoming" }, { organization_id: "o2", sport: "tennis", status: "ongoing" }],
      predictionCount: 12, notificationTypes: ["result", "result", "announcement"],
    });
    mount(<SuperAdminAnalytics />);
    await h1("Analytics");
    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(screen.getByText("Delta")).toBeInTheDocument();
    expect(screen.getByText(/football/)).toBeInTheDocument();
    expect(screen.getByText(/result/)).toBeInTheDocument();
  });
  it("reports exports an event through the API and downloads the file", async () => {
    m.listEventsForReports.mockResolvedValue([{ id: "e1", name: "Cup", sport: "football", status: "completed", start_date: "2026-05-01" }]);
    m.exportEventFile.mockResolvedValue({ filename: "cup.xlsx", mime: "x", data: "AA==" });
    mount(<SuperAdminReports />);
    await h1("Reports");
    fireEvent.click(await screen.findByRole("button", { name: "Export" }));
    await waitFor(() => expect(m.exportEventFile).toHaveBeenCalledWith("e1", "excel"));
    expect(m.downloadExportedFile).toHaveBeenCalledWith({ filename: "cup.xlsx", mime: "x", data: "AA==" });
  });
  it("reports shows an empty state with no events", async () => {
    m.listEventsForReports.mockResolvedValue([]);
    mount(<SuperAdminReports />);
    expect(await screen.findByText("No events to report on")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export all events/ })).toBeDisabled();
  });
});
