import { supabase } from "@/integrations/supabase/client";

// What the signed-in user is allowed to manage. The server stays the real gate (RLS today,
// Laravel policies in Phase 2); this only decides which screens to show.

export type OrgRole = "owner" | "organizer" | "staff" | "viewer";

export interface Access {
  isSuperAdmin: boolean;
  /** The organisation the dashboards act on. One for now; a switcher arrives with multi-org support. */
  managedOrgId: string | null;
  orgRole: OrgRole | null;
}

export const NO_ACCESS: Access = { isSuperAdmin: false, managedOrgId: null, orgRole: null };

export async function hasSuperAdminRole(userId: string): Promise<boolean> {
  const { data } = await supabase
    .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
  return !!data;
}

/** Same resolution order as before: super-admin flag, then an owned org, then the earliest membership. */
export async function fetchAccess(userId: string | null): Promise<Access> {
  if (!userId) return NO_ACCESS;
  const isSuperAdmin = await hasSuperAdminRole(userId);

  const { data: owned } = await supabase
    .from("organizations").select("id").eq("owner_id", userId)
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (owned?.id) return { isSuperAdmin, managedOrgId: owned.id, orgRole: "owner" };

  const { data: membership } = await supabase
    .from("organization_members").select("organization_id, role").eq("user_id", userId)
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (membership?.organization_id) {
    return { isSuperAdmin, managedOrgId: membership.organization_id, orgRole: (membership.role as OrgRole) ?? "viewer" };
  }
  return { isSuperAdmin, managedOrgId: null, orgRole: null };
}

export type HomeKind = "super_admin" | "organizer" | "member";

/** Which experience a user lands in after signing in. */
export async function fetchHomeKind(userId: string): Promise<HomeKind> {
  if (await hasSuperAdminRole(userId)) return "super_admin";
  const { data: owned } = await supabase
    .from("organizations").select("id").eq("owner_id", userId).limit(1).maybeSingle();
  if (owned) return "organizer";
  const { data: membership } = await supabase
    .from("organization_members").select("organization_id").eq("user_id", userId)
    .in("role", ["organizer", "staff"]).limit(1).maybeSingle();
  return membership ? "organizer" : "member";
}

/** Whether the signed-in user may manage an event (server-decided; used only to show controls). */
export async function canManageEvent(eventId: string): Promise<boolean> {
  const { data } = await supabase.rpc("can_manage_event", { _event_id: eventId });
  return !!data;
}
