import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

export interface PredictionActivity {
  matches: Array<{ id: string; round: number; match_number: number; status: string; event_id: string }>;
  /** Predictions per match id. */
  counts: Record<string, number>;
}

/** Matches of the given events with how many predictions each received. */
export async function fetchPredictionActivity(eventIds: string[]): Promise<PredictionActivity> {
  const { data: matches, error } = await supabase
    .from("matches").select("id,round,match_number,status,event_id").in("event_id", eventIds)
    .order("round", { ascending: true });
  if (error) throw toApiError(error);
  const matchList = (matches ?? []) as PredictionActivity["matches"];

  const counts: Record<string, number> = {};
  if (matchList.length) {
    const { data: preds } = await supabase.from("predictions").select("match_id").in("match_id", matchList.map((m) => m.id));
    ((preds ?? []) as Array<{ match_id: string }>).forEach((p) => { counts[p.match_id] = (counts[p.match_id] ?? 0) + 1; });
  }
  return { matches: matchList, counts };
}

/** Number of gallery items per event id. */
export async function countMediaByEvent(eventIds: string[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  if (eventIds.length === 0) return counts;
  const { data } = await supabase.from("event_photos").select("event_id").in("event_id", eventIds);
  ((data ?? []) as Array<{ event_id: string }>).forEach((p) => { counts[p.event_id] = (counts[p.event_id] ?? 0) + 1; });
  return counts;
}

export interface PlatformAnalytics {
  organizations: Array<{ id: string; name: string }>;
  events: Array<{ organization_id: string | null; sport: string | null; status: string | null }>;
  predictionCount: number;
  notificationTypes: string[];
}

export async function fetchPlatformAnalytics(): Promise<PlatformAnalytics> {
  const [orgs, events, preds, notifs] = await Promise.all([
    supabase.from("organizations").select("id,name"),
    supabase.from("events").select("organization_id,sport,status"),
    supabase.from("predictions").select("id", { count: "exact", head: true }),
    supabase.from("notifications").select("type").limit(1000),
  ]);
  return {
    organizations: (orgs.data ?? []) as PlatformAnalytics["organizations"],
    events: (events.data ?? []) as PlatformAnalytics["events"],
    predictionCount: preds.count ?? 0,
    notificationTypes: ((notifs.data ?? []) as Array<{ type: string | null }>).map((n) => n.type ?? "").filter(Boolean),
  };
}
