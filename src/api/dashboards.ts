import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

// Read-only aggregates for the Organizer and Super Admin dashboards. Counting and filtering
// stay on the server side of this boundary; the UI only renders what it is given.

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

export interface DashboardMatch {
  id: string;
  eventId: string;
  eventName: string;
  round: number;
  teamA: string;
  teamB: string;
  scoreA: number | null;
  scoreB: number | null;
  scheduledAt: string | null;
}

export interface ActivityItem {
  id: string;
  title: string;
  body: string | null;
  created_at: string;
}

const MATCH_COLUMNS =
  "id,event_id,round,score_a,score_b,scheduled_at,event:event_id(name),team_a:team_a_id(name),team_b:team_b_id(name)";

interface MatchJoin {
  id: string; event_id: string; round: number; score_a: number | null; score_b: number | null;
  scheduled_at: string | null;
  event: { name: string } | null; team_a: { name: string } | null; team_b: { name: string } | null;
}

function toDashboardMatch(r: MatchJoin): DashboardMatch {
  return {
    id: r.id,
    eventId: r.event_id,
    eventName: r.event?.name ?? "",
    round: r.round,
    teamA: r.team_a?.name ?? "TBD",
    teamB: r.team_b?.name ?? "TBD",
    scoreA: r.score_a,
    scoreB: r.score_b,
    scheduledAt: r.scheduled_at,
  };
}

// ---------------------------------------------------------------------------------------
// Organizer
// ---------------------------------------------------------------------------------------

export interface OrganizationSummary { id: string; name: string; slug: string; description: string | null }

export interface OrganizerOverview {
  org: OrganizationSummary | null;
  counts: { events: number; teams: number; live: number; predictionsToday: number };
  activity: ActivityItem[];
  liveMatches: DashboardMatch[];
  upcomingMatches: DashboardMatch[];
}

export async function fetchOrganizerOverview(orgId: string): Promise<OrganizerOverview> {
  const { data: orgRow, error: orgErr } = await supabase
    .from("organizations").select("id,name,slug,description").eq("id", orgId).maybeSingle();
  if (orgErr) throw toApiError(orgErr, "Could not load your organization");

  const { data: events, error: evErr } = await supabase
    .from("events").select("id").eq("organization_id", orgId).neq("status", "archived");
  if (evErr) throw toApiError(evErr, "Could not load your events");
  const eventIds = (events ?? []).map((e) => e.id);

  const overview: OrganizerOverview = {
    org: (orgRow as OrganizationSummary) ?? null,
    counts: { events: eventIds.length, teams: 0, live: 0, predictionsToday: 0 },
    activity: [],
    liveMatches: [],
    upcomingMatches: [],
  };
  if (eventIds.length === 0) return overview;

  const [teamRes, liveCountRes, matchRes, actRes, liveRes, nextRes] = await Promise.all([
    supabase.from("teams").select("id", { count: "exact", head: true }).in("event_id", eventIds),
    supabase.from("matches").select("id", { count: "exact", head: true }).in("event_id", eventIds).eq("status", "live"),
    supabase.from("matches").select("id").in("event_id", eventIds),
    supabase.from("notifications").select("id,title,body,created_at").in("event_id", eventIds)
      .order("created_at", { ascending: false }).limit(6),
    supabase.from("matches").select(MATCH_COLUMNS).in("event_id", eventIds).eq("status", "live").limit(6),
    supabase.from("matches").select(MATCH_COLUMNS).in("event_id", eventIds).eq("status", "pending")
      .gte("scheduled_at", new Date().toISOString()).order("scheduled_at", { ascending: true }).limit(4),
  ]);
  overview.counts.teams = teamRes.count ?? 0;
  overview.counts.live = liveCountRes.count ?? 0;
  overview.activity = (actRes.data as ActivityItem[]) ?? [];
  overview.liveMatches = ((liveRes.data as unknown as MatchJoin[]) ?? []).map(toDashboardMatch);
  overview.upcomingMatches = ((nextRes.data as unknown as MatchJoin[]) ?? []).map(toDashboardMatch);

  const matchIds = (matchRes.data ?? []).map((m) => m.id);
  if (matchIds.length) {
    const { count } = await supabase
      .from("predictions").select("id", { count: "exact", head: true })
      .in("match_id", matchIds).gte("created_at", startOfToday());
    overview.counts.predictionsToday = count ?? 0;
  }
  return overview;
}

// ---------------------------------------------------------------------------------------
// Super Admin
// ---------------------------------------------------------------------------------------

export interface PlatformOverview {
  organizations: number;
  events: number;
  users: number;
  liveMatches: number;
  predictionsToday: number;
  totalPredictions: number;
  mediaItems: number;
  activity: ActivityItem[];
  liveNow: DashboardMatch[];
}

export async function fetchPlatformOverview(): Promise<PlatformOverview> {
  const today = startOfToday();
  const [orgs, events, users, live, predToday, predTotal, media, acts, liveNow] = await Promise.all([
    supabase.from("organizations").select("id", { count: "exact", head: true }),
    supabase.from("events").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("matches").select("id", { count: "exact", head: true }).eq("status", "live"),
    supabase.from("predictions").select("id", { count: "exact", head: true }).gte("created_at", today),
    supabase.from("predictions").select("id", { count: "exact", head: true }),
    supabase.from("event_photos").select("id", { count: "exact", head: true }),
    supabase.from("notifications").select("id,title,body,created_at").order("created_at", { ascending: false }).limit(8),
    supabase.from("matches").select(MATCH_COLUMNS).eq("status", "live").limit(6),
  ]);
  // If the core counts all failed, the backend is unreachable: report it instead of showing zeros.
  const failures = [orgs, events, users].filter((r) => r.error);
  if (failures.length === 3) throw toApiError(failures[0].error, "Could not load platform metrics");
  return {
    organizations: orgs.count ?? 0,
    events: events.count ?? 0,
    users: users.count ?? 0,
    liveMatches: live.count ?? 0,
    predictionsToday: predToday.count ?? 0,
    totalPredictions: predTotal.count ?? 0,
    mediaItems: media.count ?? 0,
    activity: (acts.data as ActivityItem[]) ?? [],
    liveNow: ((liveNow.data as unknown as MatchJoin[]) ?? []).map(toDashboardMatch),
  };
}
