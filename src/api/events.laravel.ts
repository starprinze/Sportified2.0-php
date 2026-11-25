import { ApiError } from "./errors";
import { http, httpData } from "./http/client";

// Laravel implementation of the events contract. Public pages use the public directory (published events only);
// dashboards use the organisation's own endpoints (drafts included) or, for a Super Admin, the platform listing.

interface EventDto {
  id: string; name: string; slug: string; description: string | null; sport: string; start_date: string; end_date: string;
  status: string; format: string; visibility?: string; organisation?: { id: string; name: string }; created_at?: string; teams_count?: number;
}
interface Page<T> { data: T[] }

/** The UI's event rows use `organization_id`; the API nests the organisation. */
const toRow = (e: EventDto) => ({ ...e, organization_id: e.organisation?.id ?? null });

/** Event id -> organisation id, learned from listings, so writes that only get an event id can address it. */
const orgOfEvent = new Map<string, string>();
const remember = (list: EventDto[], fallbackOrg?: string | null) => {
  list.forEach((e) => { const o = e.organisation?.id ?? fallbackOrg; if (o) orgOfEvent.set(e.id, o); });
  return list;
};

interface AccessDto { is_platform_admin: boolean; memberships: Array<{ organisation: { id: string } }> }
const loadAccess = () => httpData<AccessDto>("/me/access");

async function listFor(organizationId: string | null, query: Record<string, string | number | boolean | undefined> = {}): Promise<EventDto[]> {
  let orgId = organizationId;
  if (!orgId) {
    const a = await loadAccess();
    if (a.is_platform_admin) return remember((await http<Page<EventDto>>("/admin/events", { query: { per_page: 100, ...query } })).data);
    orgId = a.memberships[0]?.organisation.id ?? null;
    if (!orgId) return [];
  }
  return remember((await http<Page<EventDto>>(`/organisations/${orgId}/events`, { query: { per_page: 100, ...query } })).data, orgId);
}

export async function orgFor(eventId: string): Promise<string> {
  const known = orgOfEvent.get(eventId);
  if (known) return known;
  const a = await loadAccess();
  const org = a.memberships[0]?.organisation.id;
  if (!org) throw new ApiError("You are not a member of an organization.", { code: "no_organization" });
  return org;
}

/** Events visible to the public (published, not archived), newest first. */
export async function listActiveEvents<T = Record<string, unknown>>(): Promise<T[]> {
  return (await http<Page<EventDto>>("/events", { query: { per_page: 100 } })).data as unknown as T[];
}

export async function getEvent<T = Record<string, unknown>>(id: string): Promise<T | null> {
  try {
    return (await httpData<EventDto>(`/events/${id}`)) as unknown as T;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export async function countEventTeams(eventId: string): Promise<number> {
  return (await getEvent<EventDto>(eventId))?.teams_count ?? 0;
}

export async function listEventOptions<T = { id: string; name: string }>(): Promise<T[]> {
  return (await listFor(null)).map((e) => ({ id: e.id, name: e.name })) as unknown as T[];
}

export async function listScopedEvents<T = { id: string; name: string }>(
  opts: { organizationId: string | null; newestFirst?: boolean; includeSport?: boolean },
): Promise<T[]> {
  const list = await listFor(opts.organizationId, { active: true });
  return list.map((e) => (opts.includeSport ? { id: e.id, name: e.name, sport: e.sport } : { id: e.id, name: e.name })) as unknown as T[];
}

export async function listEventsForReports<T = Record<string, unknown>>(): Promise<T[]> {
  return (await listFor(null)).map(toRow) as unknown as T[];
}

export async function listManagedEvents<T = Record<string, unknown>>(organizationId: string | null): Promise<T[]> {
  return (await listFor(organizationId)).map(toRow) as unknown as T[];
}

/** New events are created in the organizer's organization. They are published straight away, as before. */
export async function createEvent(input: object, organizationId: string | null): Promise<void> {
  const body = { ...input, visibility: "public" } as Record<string, unknown>;
  if (organizationId) {
    await http(`/organisations/${organizationId}/events`, { method: "POST", body });
    return;
  }
  const a = await loadAccess();
  if (a.is_platform_admin) throw new ApiError("Choose an organization for the new event.", { code: "no_organization" });
  const org = a.memberships[0]?.organisation.id;
  if (!org) throw new ApiError("You are not a member of an organization.", { code: "no_organization" });
  await http(`/organisations/${org}/events`, { method: "POST", body });
}

export async function updateEvent(id: string, patch: object): Promise<void> {
  const { status, ...rest } = patch as Record<string, unknown>;
  const org = await orgFor(id);
  if (Object.keys(rest).length > 0) await http(`/organisations/${org}/events/${id}`, { method: "PATCH", body: rest });
  if (typeof status === "string") await http(`/organisations/${org}/events/${id}/status`, { method: "PUT", body: { status } });
}

export async function deleteEvent(id: string): Promise<void> {
  await http(`/organisations/${await orgFor(id)}/events/${id}`, { method: "DELETE" });
}

export async function setEventStatus(id: string, status: string): Promise<void> {
  await http(`/organisations/${await orgFor(id)}/events/${id}/status`, { method: "PUT", body: { status } });
}

export async function listFixtureEvents<T = Record<string, unknown>>(organizationId: string | null): Promise<T[]> {
  return (await listFor(organizationId)).map((e) => ({ id: e.id, name: e.name, format: e.format, sport: e.sport })) as unknown as T[];
}
