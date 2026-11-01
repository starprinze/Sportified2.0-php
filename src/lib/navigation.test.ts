import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ADMIN_GROUPS, ORGANIZER_GROUPS, PUBLIC_ITEMS, dashboardHome, getDrawerGroups, getNavRole } from "./navigation";

const app = readFileSync(join(process.cwd(), "src/App.tsx"), "utf8");
const sect = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));
const superSection = sect("Super Admin experience", "Organizer experience");
const orgSection = sect("Organizer experience", "Backward-compatible");
const flat = (g: { items: { to: string }[] }[]) => g.flatMap((x) => x.items.map((i) => i.to));

describe("navigation role", () => {
  it("derives the four roles from existing auth state", () => {
    expect(getNavRole({ user: null, isSuperAdmin: false, canManage: false })).toBe("visitor");
    expect(getNavRole({ user: {}, isSuperAdmin: false, canManage: false })).toBe("user");
    expect(getNavRole({ user: {}, isSuperAdmin: false, canManage: true })).toBe("organizer");
    expect(getNavRole({ user: {}, isSuperAdmin: true, canManage: true })).toBe("admin");
    // a signed-out session can never look privileged
    expect(getNavRole({ user: null, isSuperAdmin: true, canManage: true })).toBe("visitor");
  });
  it("only managers have a dashboard home", () => {
    expect(dashboardHome("visitor")).toBeNull();
    expect(dashboardHome("user")).toBeNull();
    expect(dashboardHome("organizer")).toBe("/organizer");
    expect(dashboardHome("admin")).toBe("/super-admin");
  });
});

describe("drawer groups per role", () => {
  const labels = (r: Parameters<typeof getDrawerGroups>[0], c: "public" | "dashboard") => getDrawerGroups(r, c).flatMap((g) => g.items.map((i) => i.label));
  it("visitors and members see the public links only (no dashboard links)", () => {
    for (const r of ["visitor", "user"] as const) {
      expect(labels(r, "public")).toEqual(["Home", "Events", "Live", "Predictions", "Leaderboard", "Gallery", "About"]);
      expect(flat(getDrawerGroups(r, "public")).some((t) => t.startsWith("/organizer") || t.startsWith("/super-admin"))).toBe(false);
      expect(getDrawerGroups(r, "dashboard")).toEqual([]);
    }
  });
  it("managers get Dashboard first on the public site (replaces the floating button)", () => {
    expect(getDrawerGroups("organizer", "public")[0].items[0]).toMatchObject({ label: "Dashboard", to: "/organizer" });
    expect(getDrawerGroups("admin", "public")[0].items[0]).toMatchObject({ label: "Dashboard", to: "/super-admin" });
    expect(labels("organizer", "public")).toContain("Events");
  });
  it("dashboard context shows the full workspace for each manager role", () => {
    expect(getDrawerGroups("organizer", "dashboard")).toBe(ORGANIZER_GROUPS);
    expect(getDrawerGroups("admin", "dashboard")).toBe(ADMIN_GROUPS);
    expect(flat(ORGANIZER_GROUPS)).toHaveLength(10);
    expect(flat(ADMIN_GROUPS)).toHaveLength(15);
  });
  it("organizer navigation never exposes Super Admin routes", () => {
    expect(flat(ORGANIZER_GROUPS).every((t) => t.startsWith("/organizer"))).toBe(true);
    expect(flat(ADMIN_GROUPS).every((t) => t.startsWith("/super-admin"))).toBe(true);
  });
  it("has no duplicate destinations within a list", () => {
    for (const list of [flat(ORGANIZER_GROUPS), flat(ADMIN_GROUPS), PUBLIC_ITEMS.map((i) => i.to)]) expect(new Set(list).size).toBe(list.length);
  });
});

describe("every navigation target is a real route", () => {
  it("public links", () => {
    for (const { to } of PUBLIC_ITEMS) expect(app, to).toContain(`path="${to}"`);
  });
  it("organizer links", () => {
    for (const to of flat(ORGANIZER_GROUPS)) {
      if (to === "/organizer") expect(app).toContain('path="/organizer"');
      else expect(orgSection, to).toContain(`path="${to.replace("/organizer/", "")}"`);
    }
  });
  it("super admin links", () => {
    for (const to of flat(ADMIN_GROUPS)) {
      if (to === "/super-admin") expect(app).toContain('path="/super-admin"');
      else expect(superSection, to).toContain(`path="${to.replace("/super-admin/", "")}"`);
    }
  });
});

describe("legacy routes and deployment fallback are preserved", () => {
  it.each(["/admin/login", "/admin", "/admin/dashboard", "/admin/events", "/admin/teams", "/admin/fixtures", "/admin/matches", "/admin/organizations", "/admin/users", "/admin/notifications", "/admin/settings", "/org"])(
    "%s still exists exactly once",
    (p) => expect(app.split(`path="${p}"`).length - 1).toBe(1),
  );
  it("team and fixture redirects are role-aware", () => {
    for (const p of ["/admin/teams", "/admin/fixtures", "/admin/matches"]) {
      expect(app).toMatch(new RegExp(`path="${p}" element=\\{<RoleAwareRedirect `));
    }
  });
  it("has no duplicate route definitions", () => {
    const paths = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
    const dup = paths.filter((p, i) => paths.indexOf(p) !== i);
    // relative child paths legitimately repeat across the two dashboards; absolute ones must not
    expect(dup.filter((p) => p.startsWith("/"))).toEqual([]);
  });
  it("public/_redirects holds the SPA fallback", () => {
    expect(readFileSync(join(process.cwd(), "public/_redirects"), "utf8")).toMatch(/^\/\*\s+\/index\.html\s+200\s*$/m);
  });
});
