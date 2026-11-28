export interface PredictionHistoryRow {
  id: string;
  prediction: string;
  created_at: string;
  // Joined match, with team names. Shape matches what the Profile page renders.
  match: unknown;
}

export interface ProfileOverview {
  username: string;
  points: number;
  history: PredictionHistoryRow[];
}
