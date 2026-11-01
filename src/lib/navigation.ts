import type { ComponentType } from "react";
import {
  LayoutDashboard, Building2, Trophy, Users, ShieldCheck, BarChart3, FileText, Bell, Settings,
  Swords, Radio, Target, Medal, Image as ImageIcon, Home, Info, type LucideProps,
} from "lucide-react";

// Single source of truth for navigation. The drawer, the desktop public top bar
// and the dashboard rails all read from here, so they can never drift apart.

export type NavRole = "visitor" | "user" | "organizer" | "admin";

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<LucideProps>;
  /** Match the path exactly (dashboard homes, "/"). */
  end?: boolean;
}
export interface NavGroup {
  heading?: string;
  items: NavItem[];
}

export const PUBLIC_ITEMS: NavItem[] = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/events", label: "Events", icon: Trophy },
  { to: "/live", label: "Live", icon: Radio },
  { to: "/predictions", label: "Predictions", icon: Target },
  { to: "/leaderboard", label: "Leaderboard", icon: Medal },
  { to: "/gallery", label: "Gallery", icon: ImageIcon },
  { to: "/about", label: "About", icon: Info },
];

export const ORGANIZER_GROUPS: NavGroup[] = [
  {
    heading: "Workspace",
    items: [
      { to: "/organizer", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/organizer/events", label: "My Events", icon: Trophy },
      { to: "/organizer/teams", label: "Teams", icon: Users },
      { to: "/organizer/matches", label: "Matches", icon: Swords },
      { to: "/organizer/live", label: "Live Control", icon: Radio },
      { to: "/organizer/predictions", label: "Predictions", icon: Target },
      { to: "/organizer/leaderboard", label: "Leaderboard", icon: Medal },
      { to: "/organizer/gallery", label: "Gallery", icon: ImageIcon },
      { to: "/organizer/notifications", label: "Notifications", icon: Bell },
      { to: "/organizer/settings", label: "Organization Settings", icon: Building2 },
    ],
  },
];

export const ADMIN_GROUPS: NavGroup[] = [
  {
    heading: "Overview",
    items: [
      { to: "/super-admin", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/super-admin/organizations", label: "Organizations", icon: Building2 },
      { to: "/super-admin/events", label: "Events", icon: Trophy },
      { to: "/super-admin/teams", label: "Teams", icon: Users },
      { to: "/super-admin/matches", label: "Fixtures", icon: Swords },
      { to: "/super-admin/live", label: "Live Control", icon: Radio },
    ],
  },
  {
    heading: "Engagement",
    items: [
      { to: "/super-admin/predictions", label: "Predictions", icon: Target },
      { to: "/super-admin/leaderboard", label: "Leaderboard", icon: Medal },
      { to: "/super-admin/gallery", label: "Gallery", icon: ImageIcon },
    ],
  },
  {
    heading: "People & access",
    items: [
      { to: "/super-admin/users", label: "Users", icon: Users },
      { to: "/super-admin/roles", label: "Roles & Permissions", icon: ShieldCheck },
    ],
  },
  {
    heading: "Insight",
    items: [
      { to: "/super-admin/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/super-admin/reports", label: "Reports", icon: FileText },
    ],
  },
  {
    heading: "System",
    items: [
      { to: "/super-admin/notifications", label: "Notifications", icon: Bell },
      { to: "/super-admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

/** Derives the navigation role from the existing auth state (no new permissions). */
export function getNavRole(a: { user: unknown; isSuperAdmin: boolean; canManage: boolean }): NavRole {
  if (!a.user) return "visitor";
  if (a.isSuperAdmin) return "admin";
  if (a.canManage) return "organizer";
  return "user";
}

export function dashboardHome(role: NavRole): string | null {
  return role === "admin" ? "/super-admin" : role === "organizer" ? "/organizer" : null;
}

/** Groups shown in the slide-out drawer. */
export function getDrawerGroups(role: NavRole, context: "public" | "dashboard"): NavGroup[] {
  const home = dashboardHome(role);
  if (context === "dashboard") {
    return role === "admin" ? ADMIN_GROUPS : role === "organizer" ? ORGANIZER_GROUPS : [];
  }
  const explore: NavGroup = { heading: "Explore", items: PUBLIC_ITEMS };
  if (!home) return [explore];
  // Replaces the old floating Dashboard button: managers get it at the top.
  return [
    { heading: "Workspace", items: [{ to: home, label: "Dashboard", icon: LayoutDashboard, end: true }] },
    explore,
  ];
}

export const ROLE_LABEL: Record<NavRole, string> = {
  visitor: "Visitor", user: "Member", organizer: "Organizer", admin: "Super Admin",
};
