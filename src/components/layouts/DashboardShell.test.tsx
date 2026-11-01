import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { Providers, organizer, superAdmin, type AuthState } from "@/test/navHarness";
import { ADMIN_GROUPS, ORGANIZER_GROUPS } from "@/lib/navigation";

const auth = vi.hoisted(() => ({ value: null as unknown as AuthState }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));
import DashboardShell from "./DashboardShell";

const mount = (a: AuthState, groups: typeof ORGANIZER_GROUPS, path: string, role = "Organizer") => {
  auth.value = a;
  return render(
    <Providers path={path}>
      <Routes><Route element={<DashboardShell tagline="Tournament manager" roleLabel={role} groups={groups} />}><Route path="*" element={<div>page body</div>} /></Route></Routes>
    </Providers>,
  );
};
afterEach(cleanup);

describe("DashboardShell", () => {
  it("renders the page body inside a focusable main landmark", () => {
    mount(organizer(), ORGANIZER_GROUPS, "/organizer/teams");
    expect(screen.getByRole("main")).toHaveTextContent("page body");
  });
  it("organizer: full rail lists all 10 items, active item marked, no Super Admin links", () => {
    mount(organizer(), ORGANIZER_GROUPS, "/organizer/teams");
    const rails = screen.getAllByRole("navigation", { name: "Dashboard" }); // tablet rail + desktop rail
    expect(rails).toHaveLength(2);
    const desktop = rails[1];
    expect(within(desktop).getAllByRole("link")).toHaveLength(10);
    expect(within(desktop).getByRole("link", { name: "Teams" })).toHaveAttribute("aria-current", "page");
    expect(within(desktop).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
    expect(within(desktop).queryByText("Organizations")).toBeNull();
  });
  it("tablet icon rail: every icon link has an accessible name", () => {
    mount(organizer(), ORGANIZER_GROUPS, "/organizer");
    const tablet = screen.getAllByRole("navigation", { name: "Dashboard" })[0];
    const names = within(tablet).getAllByRole("link").map((a) => a.getAttribute("aria-label"));
    expect(names).toHaveLength(10);
    expect(names.every(Boolean)).toBe(true);
    expect(within(tablet).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  });
  it("super admin: grouped platform rail with all 15 destinations", () => {
    mount(superAdmin(), ADMIN_GROUPS, "/super-admin/users", "Super Admin");
    const desktop = screen.getAllByRole("navigation", { name: "Dashboard" })[1];
    expect(within(desktop).getAllByRole("link")).toHaveLength(15);
    expect(within(desktop).getByText("People & access")).toBeInTheDocument();
    expect(within(desktop).getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
  });
  it("end-matching: the dashboard home is not active on a sub-page", () => {
    mount(superAdmin(), ADMIN_GROUPS, "/super-admin/events", "Super Admin");
    const desktop = screen.getAllByRole("navigation", { name: "Dashboard" })[1];
    expect(within(desktop).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });
  it("mobile menu button opens the drawer with the workspace navigation", () => {
    mount(organizer(), ORGANIZER_GROUPS, "/organizer");
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(within(dialog).getByRole("link", { name: "Live Control" })).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "View public site" })).toBeInTheDocument();
  });
  it("theme switching works from the top bar and is remembered", () => {
    localStorage.clear(); mount(organizer(), ORGANIZER_GROUPS, "/organizer");
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    fireEvent.click(within(group).getByRole("radio", { name: "Light" }));
    expect(localStorage.getItem("sportified-theme")).toBe("light");
  });
  it("signs out from the rail", async () => {
    const a = organizer(); mount(a, ORGANIZER_GROUPS, "/organizer");
    fireEvent.click(screen.getAllByRole("button", { name: /sign out/i })[0]);
    await waitFor(() => expect(a.signOut).toHaveBeenCalled());
  });
});
