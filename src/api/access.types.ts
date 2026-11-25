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

export type HomeKind = "super_admin" | "organizer" | "member";
