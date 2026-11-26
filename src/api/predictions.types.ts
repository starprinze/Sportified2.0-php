export type PredictionChoice = "team_a" | "team_b" | "draw";

export interface LeaderboardRow {
  event_id: string;
  user_id: string;
  username: string | null;
  total_points: number;
  correct_predictions: number;
}
