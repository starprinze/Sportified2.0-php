import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link } from "react-router-dom";
import { Providers, guest, member, organizer, staff, superAdmin, type AuthState } from "@/test/navHarness";

const auth = vi.hoisted(() => ({ value: null as unknown as AuthState }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));
import { AppDrawer } from "./AppDrawer";

const mount = (a: AuthState, o: { path?: string; context?: "public" | "dashboard" } = {}) => {
  auth.value = a;
  return render(<Providers path={o.path ?? "/"}><AppDrawer context={o.context} /><Link to="/events">outside</Link></Providers>);
};
const open = () => fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
const links = () => within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link").map((a) => a.textContent);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("AppDrawer: role-aware content", () => {
  it("visitor: public links, Create account + Sign in, no Profile or Sign out", () => {
    mount(guest()); open();
    expect(links()).toEqual(["Home", "Events", "Live", "Predictions", "Leaderboard", "Gallery", "About"]);
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", expect.stringContaining("/login?mode=signup&redirect="));
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
    expect(screen.queryByText("Profile")).toBeNull();
  });
  it("member: adds Profile and Sign out, still no dashboard", () => {
    mount(member()); open();
    expect(links()).toContain("Profile");
    expect(links()).not.toContain("Dashboard");
    expect(screen.getByText("fan@example.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
  });
  it("organizer on the public site: Dashboard first (the old floating button), then public links", () => {
    mount(organizer()); open();
    expect(links().slice(0, 3)).toEqual(["Dashboard", "Home", "Events"]);
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/organizer");
    expect(screen.getByText("Organizer")).toBeInTheDocument();
  });
  it("staff are labelled Staff; Super Admin gets the platform dashboard", () => {
    const { unmount } = mount(staff()); open(); expect(screen.getByText("Staff")).toBeInTheDocument(); unmount(); cleanup();
    mount(superAdmin()); open();
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/super-admin");
    expect(screen.getByText("Super Admin")).toBeInTheDocument();
  });
  it("dashboard context shows the full workspace and a View public site link", () => {
    mount(organizer(), { context: "dashboard", path: "/organizer/teams" }); open();
    expect(links()).toEqual(expect.arrayContaining(["Dashboard", "My Events", "Teams", "Matches", "Live Control", "Organization Settings", "Profile", "View public site"]));
    expect(links()).not.toContain("Organizations");
  });
  it("Super Admin dashboard drawer exposes the grouped platform navigation", () => {
    mount(superAdmin(), { context: "dashboard", path: "/super-admin" }); open();
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const h of ["Overview", "Engagement", "People & access", "Insight", "System"]) expect(within(nav).getByText(h)).toBeInTheDocument();
    expect(links()).toEqual(expect.arrayContaining(["Organizations", "Roles & Permissions", "Analytics", "Reports"]));
  });
  it("shows a placeholder, not sign-in buttons, while auth is still loading", () => {
    mount({ ...guest(), loading: true }); open();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });
});

describe("AppDrawer: behaviour", () => {
  it("marks the current page with aria-current", () => {
    mount(guest(), { path: "/events" }); open();
    expect(screen.getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });
  it("is a labelled dialog with the menu button as its trigger", () => {
    mount(guest());
    const trigger = screen.getByRole("button", { name: "Open menu" });
    open();
    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });
  it("closes on Escape and returns focus to the menu button", async () => {
    mount(guest());
    const trigger = screen.getByRole("button", { name: "Open menu" });
    trigger.focus(); open();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
  it("closes when a link is chosen", async () => {
    mount(guest()); open();
    fireEvent.click(screen.getByRole("link", { name: "Events" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("closes via the close button", async () => {
    mount(guest()); open();
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("signs out and closes", async () => {
    const a = member(); mount(a); open();
    fireEvent.click(screen.getByRole("button", { name: /sign out/i }));
    await waitFor(() => expect(a.signOut).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("contains working theme switching (Light / Dark / System, remembered)", () => {
    mount(guest()); open();
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    expect(within(group).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Light", "Dark", "System"]);
    fireEvent.click(within(group).getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("sportified-theme")).toBe("dark");
  });
});
