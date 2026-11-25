export interface TeamProfileData<TTeam, TEvent, TMatch> {
  team: TTeam;
  event: TEvent | null;
  canManage: boolean;
  /** Every team with the same name (identity across events), including this one. */
  sameNameTeams: TTeam[];
  /** Completed matches involving any of those teams. */
  history: TMatch[];
  eventsById: Record<string, TEvent>;
  /** Same-name teams plus opponents, by id. */
  teamsById: Record<string, TTeam>;
}

export interface TeamPatch { name: string; captain: string; department: string; roster: string | null; logo_url: string | null }
