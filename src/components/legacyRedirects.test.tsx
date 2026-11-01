import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const auth = vi.hoisted(() => ({ value: { isSuperAdmin: false, loading: false } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));
// Reads the legacy redirect routes straight from App.tsx (the source of truth) rather than
// mounting the whole app with its providers and lazy pages.
import appSource from "@/App.tsx?raw";
import { RoleAwareRedirect } from "@/components/RoleAwareRedirect";

type Rule = { from: string; sa: string; org: string };
const rules: Rule[] = [...appSource.matchAll(/<Route path="(\/admin[^"]*)" element=\{<RoleAwareRedirect superAdminTo="([^"]+)" organizerTo="([^"]+)" \/>\} \/>/g)]
  .map((m) => ({ from: m[1], sa: m[2], org: m[3] }));

const Where = () => { const l = useLocation(); return <div data-testid="at">{l.pathname}</div>; };
function visit(rule: Rule, superAdmin: boolean) {
  auth.value = { isSuperAdmin: superAdmin, loading: false };
  render(
    <MemoryRouter initialEntries={[rule.from]}>
      <Routes>
        <Route path={rule.from} element={<RoleAwareRedirect superAdminTo={rule.sa} organizerTo={rule.org} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => { auth.value = { isSuperAdmin: false, loading: false }; });
afterEach(cleanup);

describe("legacy /admin/* redirects", () => {
  it("covers every legacy path that existed before", () => {
    expect(rules.map((r) => r.from).sort()).toEqual([
      "/admin", "/admin/dashboard", "/admin/events", "/admin/fixtures", "/admin/matches",
      "/admin/notifications", "/admin/organizations", "/admin/settings", "/admin/teams", "/admin/users",
    ]);
  });
  it.each(rules)("$from sends a Super Admin to $sa", (rule) => {
    visit(rule, true);
    expect(screen.getByTestId("at")).toHaveTextContent(rule.sa);
  });
  it.each(rules)("$from sends an organizer somewhere an organizer can open ($org)", (rule) => {
    visit(rule, false);
    expect(screen.getByTestId("at")).toHaveTextContent(rule.org);
    expect(rule.org.startsWith("/organizer")).toBe(true);
  });
  it("never sends an organizer into the Super Admin area", () => {
    expect(rules.filter((r) => r.org.startsWith("/super-admin"))).toEqual([]);
  });
});
