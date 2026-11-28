export interface PredictionActivity {
  matches: Array<{ id: string; round: number; match_number: number; status: string; event_id: string }>;
  /** Predictions per match id. */
  counts: Record<string, number>;
}

export interface PlatformAnalytics {
  organizations: Array<{ id: string; name: string }>;
  events: Array<{ organization_id: string | null; sport: string | null; status: string | null }>;
  predictionCount: number;
  notificationTypes: string[];
}
