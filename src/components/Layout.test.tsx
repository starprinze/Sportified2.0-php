import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Route, Routes } from "react-router-dom";
import { Providers, guest, member, organizer, superAdmin, type AuthState } from "@/test/navHarness";

const auth = vi.hoisted(() => ({ value: null as unknown as AuthState }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));
const live = vi.hoisted(() => ({ n: 0 }));
vi.mock("@/hooks/useLiveMatchCount", () => ({ useLiveMatchCount: () => live.n }));
import Layout from "./Layout";

const mount = (a: AuthState, path = "/") => {
  auth.value = a;
  return render(<Providers path={path}><Routes><Route element={<Layout />}><Route path="*" element={<p>page</p>} /></Route></Routes></Providers>);
};
afterEach(() => { cleanup(); live.n = 0; });

describe("public Layout: one navigation model", () => {
  it("the bottom tab bar and floating dashboard button are fully retired", () => {
    for (const f of ["MobileBottomNav", "FloatingDashboardButton"]) {
      expect(existsSync(join(process.cwd(), `src/components/${f}.tsx`)), f).toBe(false);
      for (const file of ["src/components/Layout.tsx", "src/App.tsx"]) expect(readFileSync(join(process.cwd(), file), "utf8"), `${file} mentions ${f}`).not.toContain(f);
    }
    mount(organizer());
    // nothing in the page is pinned to the bottom of the viewport
    expect(document.querySelectorAll('[class*="bottom-0"], [class*="bottom-4"], [class*="bottom-6"]')).toHaveLength(0);
  });
  it("has exactly one menu button, at the start of the top bar, and a skip link", () => {
    mount(guest());
    expect(screen.getAllByRole("button", { name: "Open menu" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: /skip to content/i })).toHaveAttribute("href", "#main");
    expect(screen.getByRole("main")).toHaveTextContent("page");
  });
  it("desktop top bar lists the seven public links and marks the current one", () => {
    mount(guest(), "/events/abc");
    const primary = screen.getByRole("navigation", { name: "Primary" });
    expect(within(primary).getAllByRole("link").map((a) => a.textContent)).toEqual(["Home", "Events", "Live", "Predictions", "Leaderboard", "Gallery", "About"]);
    expect(within(primary).getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page");
    expect(within(primary).getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });
  it("visitor: Sign in and Create account in the top bar; manager: Dashboard replaces the floating button", () => {
    const { unmount } = mount(guest());
    expect(screen.getAllByRole("link", { name: "Create account" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: /^Dashboard$/ })).toBeNull();
    unmount(); cleanup();
    mount(organizer());
    expect(screen.getByRole("link", { name: /Dashboard/ })).toHaveAttribute("href", "/organizer");
    cleanup(); mount(superAdmin());
    expect(screen.getByRole("link", { name: /Dashboard/ })).toHaveAttribute("href", "/super-admin");
  });
  it("members see Profile and Sign out but no Dashboard", () => {
    mount(member());
    expect(screen.getByRole("link", { name: /Profile/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign out/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Dashboard/ })).toBeNull();
  });
  it("theme switching is available in the desktop top bar", () => {
    mount(guest());
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument();
  });
  it("keeps the /admin/login footer link", () => {
    mount(guest());
    expect(screen.getByRole("link", { name: /organizer login/i })).toHaveAttribute("href", "/admin/login");
  });
  it("shows the contextual LIVE chip only while matches are live", () => {
    mount(guest()); expect(screen.queryByRole("link", { name: /live match/i })).toBeNull(); cleanup();
    live.n = 2; mount(guest());
    expect(screen.getAllByRole("link", { name: "2 live matches, view now" })[0]).toHaveAttribute("href", "/live");
  });
});
