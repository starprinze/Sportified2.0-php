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

export interface OrganizationSummary { id: string; name: string; slug: string; description: string | null }

export interface OrganizerOverview {
  org: OrganizationSummary | null;
  counts: { events: number; teams: number; live: number; predictionsToday: number };
  activity: ActivityItem[];
  liveMatches: DashboardMatch[];
  upcomingMatches: DashboardMatch[];
}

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
