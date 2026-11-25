import { backendFor } from "./backend";
import * as laravel from "./organizations.laravel";
import * as supabaseOrgs from "./organizations.supabase";
import type { MemberRecord, OrganizationProfile, OrganizationRecord } from "./organizations.types";

// Organisation management. Implementation per module: VITE_API_BACKEND_ORGANIZATIONS=laravel (default supabase).

export type { MemberRecord, OrganizationProfile, OrganizationRecord };

const impl = () => (backendFor("organizations") === "laravel" ? laravel : supabaseOrgs);

/** Every organization the caller can see, newest first, with how many events each has. */
export const listOrganizationsWithEventCounts = (): Promise<OrganizationRecord[]> => impl().listOrganizationsWithEventCounts();
/** The current user becomes the owner (Laravel: non-admins submit an application that a Super Admin approves). */
export const createOrganization = (input: { name: string; description: string | null; ownerId?: string }): Promise<void> => impl().createOrganization(input);
export const updateOrganization = (id: string, patch: { name: string; description: string | null }): Promise<void> => impl().updateOrganization(id, patch);
export const deleteOrganization = (id: string): Promise<void> => impl().deleteOrganization(id);
export const getOrganizationProfile = (id: string): Promise<OrganizationProfile | null> => impl().getOrganizationProfile(id);
/** Members of an organization with their display names, oldest first. */
export const listOrganizationMembers = (orgId: string): Promise<MemberRecord[]> => impl().listOrganizationMembers(orgId);
export const changeMemberRole = (memberId: string, role: string): Promise<void> => impl().changeMemberRole(memberId, role);
export const removeMember = (memberId: string): Promise<void> => impl().removeMember(memberId);
