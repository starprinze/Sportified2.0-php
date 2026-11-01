import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const auth = vi.hoisted(() => ({ value: { isSuperAdmin: false, loading: false } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));
import { RoleAwareRedirect } from "./RoleAwareRedirect";

const Where = () => { const l = useLocation(); return <div data-testid="at">{l.pathname + l.search + l.hash}</div>; };
const go = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/teams" element={<RoleAwareRedirect superAdminTo="/super-admin/teams" organizerTo="/organizer/teams" />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
beforeEach(() => { auth.value = { isSuperAdmin: false, loading: false }; });
afterEach(cleanup);

describe("RoleAwareRedirect", () => {
  it("sends a Super Admin to the platform-wide page", () => {
    auth.value = { isSuperAdmin: true, loading: false };
    go("/admin/teams"); expect(screen.getByTestId("at")).toHaveTextContent("/super-admin/teams");
  });
  it("sends organizers, staff and signed-out visitors to the organizer route (its guard handles sign-in)", () => {
    go("/admin/teams"); expect(screen.getByTestId("at")).toHaveTextContent("/organizer/teams");
  });
  it("keeps the query string and hash", () => {
    auth.value = { isSuperAdmin: true, loading: false };
    go("/admin/teams?event=42#top"); expect(screen.getByTestId("at")).toHaveTextContent("/super-admin/teams?event=42#top");
  });
  it("waits for auth to resolve instead of redirecting to the wrong place", () => {
    auth.value = { isSuperAdmin: false, loading: true };
    go("/admin/teams");
    expect(screen.queryByTestId("at")).toBeNull();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
