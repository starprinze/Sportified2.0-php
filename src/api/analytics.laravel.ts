import { http } from "./http/client";
import { fetchEventMatches } from "./matches.laravel";
import { countEventMedia } from "./media.laravel";
import type { PlatformAnalytics, PredictionActivity } from "./analytics.types";

export async function fetchPredictionActivity(eventIds: string[]): Promise<PredictionActivity> {
  const perEvent = await Promise.all(eventIds.map(async (id) => {
    const matches = await fetchEventMatches<PredictionActivity["matches"][number]>(id);
    // Counts are public per-event aggregates; an event that is not public simply has none to show.
    const counts = await http<{ data: { per_match?: Record<string, number> } }>(`/events/${id}/predictions/count`).then((r) => r.data.per_match ?? {}, () => ({}));
    return { matches, counts };
  }));
  const counts: Record<string, number> = {};
  perEvent.forEach((e) => Object.assign(counts, e.counts));
  return { matches: perEvent.flatMap((e) => e.matches).sort((a, b) => a.round - b.round), counts };
}

export async function countMediaByEvent(eventIds: string[]): Promise<Record<string, number>> {
  if (eventIds.length === 0) return {};
  const out: Record<string, number> = {};
  await Promise.all(eventIds.map(async (id) => { out[id] = await countEventMedia(id).catch(() => 0); }));
  return out;
}

export async function fetchPlatformAnalytics(): Promise<PlatformAnalytics> {
  const d = (await http<{ data: { organisation_list: Array<{ id: string; name: string }>; event_list: PlatformAnalytics["events"]; total_predictions: number; notification_types: string[] } }>("/admin/overview")).data;
  return { organizations: d.organisation_list, events: d.event_list, predictionCount: d.total_predictions, notificationTypes: d.notification_types };
}
