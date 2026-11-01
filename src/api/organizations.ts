import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  created_at: string;
  eventCount: number;
}

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);

/** Every organization the caller can see, newest first, with how many events each has. */
export async function listOrganizationsWithEventCounts(): Promise<OrganizationRecord[]> {
  const { data } = await supabase
    .from("organizations").select("id,name,slug,description,created_at").order("created_at", { ascending: false });
  const list = (data as Array<Omit<OrganizationRecord, "eventCount">> | null) ?? [];

  const { data: events } = await supabase.from("events").select("organization_id");
  const tally: Record<string, number> = {};
  ((events ?? []) as Array<{ organization_id: string | null }>).forEach((e) => {
    if (e.organization_id) tally[e.organization_id] = (tally[e.organization_id] ?? 0) + 1;
  });
  return list.map((o) => ({ ...o, eventCount: tally[o.id] ?? 0 }));
}

/** The current user becomes the owner. Slugs get a short random suffix so names can repeat. */
export async function createOrganization(input: { name: string; description: string | null; ownerId?: string }): Promise<void> {
  const ownerId = input.ownerId ?? (await supabase.auth.getUser()).data.user?.id;
  const slug = `${slugify(input.name) || "org"}-${Math.random().toString(36).slice(2, 6)}`;
  const { error } = await supabase
    .from("organizations")
    .insert({ name: input.name.trim(), description: input.description?.trim() || null, slug, owner_id: ownerId });
  if (error) throw toApiError(error);
}

export async function updateOrganization(id: string, patch: { name: string; description: string | null }): Promise<void> {
  const { error } = await supabase
    .from("organizations").update({ name: patch.name.trim(), description: patch.description?.trim() || null }).eq("id", id);
  if (error) throw toApiError(error);
}

export async function deleteOrganization(id: string): Promise<void> {
  const { error } = await supabase.from("organizations").delete().eq("id", id);
  if (error) throw toApiError(error);
}

export interface OrganizationProfile { name: string; description: string | null; slug: string }

export async function getOrganizationProfile(id: string): Promise<OrganizationProfile | null> {
  const { data } = await supabase.from("organizations").select("name,description,slug").eq("id", id).maybeSingle();
  return (data as OrganizationProfile | null) ?? null;
}

export interface MemberRecord { id: string; user_id: string; role: string; username: string | null }

/** Members of an organization with their display names, oldest first. */
export async function listOrganizationMembers(orgId: string): Promise<MemberRecord[]> {
  const { data: mem } = await supabase
    .from("organization_members").select("id,user_id,role").eq("organization_id", orgId)
    .order("created_at", { ascending: true });
  const rows = (mem as Array<{ id: string; user_id: string; role: string }> | null) ?? [];
  const names: Record<string, string | null> = {};
  if (rows.length) {
    const { data: profs } = await supabase.from("profiles").select("user_id,username").in("user_id", rows.map((m) => m.user_id));
    ((profs ?? []) as Array<{ user_id: string; username: string | null }>).forEach((p) => { names[p.user_id] = p.username; });
  }
  return rows.map((m) => ({ ...m, username: names[m.user_id] ?? null }));
}

export async function changeMemberRole(memberId: string, role: string): Promise<void> {
  const { error } = await supabase.from("organization_members").update({ role: role as never }).eq("id", memberId);
  if (error) throw toApiError(error);
}

export async function removeMember(memberId: string): Promise<void> {
  const { error } = await supabase.from("organization_members").delete().eq("id", memberId);
  if (error) throw toApiError(error);
}
