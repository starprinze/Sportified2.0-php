import { http } from "./http/client";
import type { ActivityItem, DashboardMatch, OrganizerOverview, PlatformOverview } from "./dashboards.types";

interface DMatch { id: string; event_id: string; event_name: string; round: number; team_a: string; team_b: string; score_a: number | null; score_b: number | null; scheduled_at: string | null }
const toMatch = (m: DMatch): DashboardMatch => ({ id: m.id, eventId: m.event_id, eventName: m.event_name, round: m.round, teamA: m.team_a, teamB: m.team_b, scoreA: m.score_a, scoreB: m.score_b, scheduledAt: m.scheduled_at });

export async function fetchOrganizerOverview(orgId: string): Promise<OrganizerOverview> {
  const d = (await http<{ data: { org: OrganizerOverview["org"]; counts: { events: number; teams: number; live: number; predictions_today: number }; activity: ActivityItem[]; live_matches: DMatch[]; upcoming_matches: DMatch[] } }>(`/organisations/${orgId}/overview`)).data;
  return { org: d.org, counts: { events: d.counts.events, teams: d.counts.teams, live: d.counts.live, predictionsToday: d.counts.predictions_today }, activity: d.activity, liveMatches: d.live_matches.map(toMatch), upcomingMatches: d.upcoming_matches.map(toMatch) };
}

export async function fetchPlatformOverview(): Promise<PlatformOverview> {
  const d = (await http<{ data: Record<string, unknown> & { activity: ActivityItem[]; live_now: DMatch[] } }>("/admin/overview")).data;
  return {
    organizations: d.organisations as number, events: d.events as number, users: d.users as number, liveMatches: d.live_matches as number,
    predictionsToday: d.predictions_today as number, totalPredictions: d.total_predictions as number, mediaItems: d.media_items as number,
    activity: d.activity, liveNow: d.live_now.map(toMatch),
  };
}
