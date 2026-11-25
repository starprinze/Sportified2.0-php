import { httpData } from "./http/client";
import type { Access, HomeKind, OrgRole } from "./access.types";
import { NO_ACCESS } from "./access.types";

interface AccessDto {
  is_platform_admin: boolean;
  memberships: Array<{ organisation: { id: string; name: string; slug: string }; role: string | null; permissions: string[] }>;
}

/** The UI still spells it "organizer"; the API uses "organiser". */
const toUiRole = (r: string | null): OrgRole | null => (r === "organiser" ? "organizer" : (r as OrgRole | null));
/** Roles that open the organiser area. Referee, media and volunteer get their own screens in later stages. */
const MANAGING = new Set(["owner", "organiser", "staff"]);

let cached: Promise<AccessDto> | null = null;
const load = () => (cached ??= httpData<AccessDto>("/me/access").catch((e) => { cached = null; throw e; }));
/** Forget what we know (call after sign-in/out or when roles may have changed). */
export const resetAccessCache = () => { cached = null; };

export async function hasSuperAdminRole(_userId: string): Promise<boolean> {
  return (await load()).is_platform_admin;
}

/** First membership (the API returns them oldest first); a switcher for several organisations comes later. */
export async function fetchAccess(userId: string | null): Promise<Access> {
  if (!userId) return NO_ACCESS;
  resetAccessCache();
  const a = await load();
  const first = a.memberships[0];
  return { isSuperAdmin: a.is_platform_admin, managedOrgId: first?.organisation.id ?? null, orgRole: toUiRole(first?.role ?? null) };
}

export async function fetchHomeKind(_userId: string): Promise<HomeKind> {
  resetAccessCache();
  const a = await load();
  if (a.is_platform_admin) return "super_admin";
  return a.memberships.some((m) => m.role && MANAGING.has(m.role)) ? "organizer" : "member";
}

/** Whether the caller may manage the event: the server decides (and enforces it again on every write). */
export async function canManageEvent(eventId: string): Promise<boolean> {
  return (await httpData<{ manage: boolean }>(`/events/${eventId}/abilities`)).manage;
}
