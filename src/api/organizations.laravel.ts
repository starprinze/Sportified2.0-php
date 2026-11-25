import { ApiError } from "./errors";
import { http, httpData } from "./http/client";
import type { MemberRecord, OrganizationProfile, OrganizationRecord } from "./organizations.types";

// Laravel implementation. Platform-wide lists/deletes use /admin/*, everything else the caller's own /organisations/{id}.

interface OrgDto { id: string; name: string; slug: string; description: string | null; created_at: string; members_count?: number }
interface Page<T> { data: T[] }

/** The UI says "organizer"; the API says "organiser". */
const toApiRole = (r: string) => (r === "organizer" ? "organiser" : r);
const toUiRole = (r: string | null) => (r === "organiser" ? "organizer" : (r ?? "viewer"));

/** Platform admin list. Event counts arrive with the events module (Stage 4). */
export async function listOrganizationsWithEventCounts(): Promise<OrganizationRecord[]> {
  const res = await http<Page<OrgDto>>("/admin/organisations", { query: { per_page: 100 } });
  return res.data.map((o) => ({ id: o.id, name: o.name, slug: o.slug, description: o.description, created_at: o.created_at, eventCount: 0 }));
}

/**
 * A Super Admin creates the organisation directly (owned by themselves, as before). Anyone else applies: with onboarding
 * in review mode the application waits for approval, in auto mode the organisation exists straight away.
 */
export async function createOrganization(input: { name: string; description: string | null; ownerId?: string }): Promise<void> {
  const me = await httpData<{ email: string; is_platform_admin: boolean }>("/me");
  const body = { name: input.name.trim(), description: input.description?.trim() || null, type: "independent", contact_email: me.email };
  if (me.is_platform_admin) {
    await http("/admin/organisations", { method: "POST", body: { ...body, owner_email: me.email } });
    return;
  }
  const app = await httpData<{ status: string }>("/organisation-applications", { method: "POST", body });
  if (app.status !== "approved") {
    throw new ApiError("Application submitted. A platform administrator will review it before the organization is created.", { code: "application_pending" });
  }
}

export async function updateOrganization(id: string, patch: { name: string; description: string | null }): Promise<void> {
  await http(`/organisations/${id}`, { method: "PATCH", body: { name: patch.name.trim(), description: patch.description?.trim() || null } });
}

export async function deleteOrganization(id: string): Promise<void> {
  await http(`/admin/organisations/${id}`, { method: "DELETE" });
}

export async function getOrganizationProfile(id: string): Promise<OrganizationProfile | null> {
  try {
    const o = await httpData<OrgDto>(`/organisations/${id}`);
    return { name: o.name, description: o.description, slug: o.slug };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/** Member endpoints live under the organisation; the one whose members were last listed (or the first membership) is used. */
let currentOrg: string | null = null;

interface MemberDto { id: string; role: string | null; user: { id: string; name: string } }

export async function listOrganizationMembers(orgId: string): Promise<MemberRecord[]> {
  currentOrg = orgId;
  const res = await http<Page<MemberDto>>(`/organisations/${orgId}/members`);
  return res.data.map((m) => ({ id: m.id, user_id: m.user.id, role: toUiRole(m.role), username: m.user.name }));
}

export async function changeMemberRole(memberId: string, role: string): Promise<void> {
  await http(`/organisations/${await orgFor()}/members/${memberId}`, { method: "PATCH", body: { role: toApiRole(role) } });
}

export async function removeMember(memberId: string): Promise<void> {
  await http(`/organisations/${await orgFor()}/members/${memberId}`, { method: "DELETE" });
}

async function orgFor(): Promise<string> {
  if (currentOrg) return currentOrg;
  const a = await httpData<{ memberships: Array<{ organisation: { id: string } }> }>("/me/access");
  const id = a.memberships[0]?.organisation.id;
  if (!id) throw new ApiError("No organization selected.", { code: "no_organization" });
  return (currentOrg = id);
}
