/** Sections of the home page that load independently. */
export type HomeSection = "events" | "live" | "upcoming" | "results" | "leaderboard" | "highlights" | "teams" | "matches";

export interface HomeData<TEvent, TMatch, TLeader, TPhoto, TTeam, TMatchLight> {
  events: TEvent[];
  liveMatches: TMatch[];
  upcomingMatches: TMatch[];
  recentResults: TMatch[];
  topPlayers: TLeader[];
  highlights: TPhoto[];
  teams: TTeam[];
  matches: TMatchLight[];
  /** Sections whose query failed. Their lists above are empty, which is not the same as "nothing to show". */
  failed: HomeSection[];
}

