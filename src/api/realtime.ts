import { supabase } from "@/integrations/supabase/client";

// Live updates, expressed as TOPICS (what the screen cares about), not as database tables.
// Today a topic maps to a Supabase realtime subscription. When the Laravel backend arrives a topic maps
// to a polled endpoint and, in Phase 3, to a Reverb channel, with no change to any screen.

export type ChangeType = "INSERT" | "UPDATE" | "DELETE";

export type RealtimeTopic =
  /** Matches: every match (omit eventId) or one event's matches. `only` limits to one kind of change. */
  | { kind: "matches"; eventId?: string; only?: ChangeType }
  | { kind: "notifications" }
  | { kind: "event-photos"; eventId: string }
  | { kind: "live-streams"; eventId: string }
  | { kind: "match-events"; matchId: string }
  | { kind: "match-reactions"; matchId: string };

export type SubscribeTarget = RealtimeTopic & {
  /** Called with true once connected, false if the connection drops. */
  onStatus?: (connected: boolean) => void;
};

export interface RealtimeChange<T> {
  type: ChangeType;
  /** The new row (undefined for DELETE). */
  row: T | undefined;
  /** The previous row (only the key fields are guaranteed on DELETE). */
  old: Partial<T> | undefined;
}

interface Binding { table: string; filter?: string; event: ChangeType | "*" }

/** How the current (Supabase) backend realises each topic. Exported for tests. */
export function bindingFor(topic: RealtimeTopic): Binding {
  switch (topic.kind) {
    case "matches":
      return { table: "matches", event: topic.only ?? "*", ...(topic.eventId ? { filter: `event_id=eq.${topic.eventId}` } : {}) };
    case "notifications":
      return { table: "notifications", event: "*" };
    case "event-photos":
      return { table: "event_photos", event: "*", filter: `event_id=eq.${topic.eventId}` };
    case "live-streams":
      return { table: "live_streams", event: "*", filter: `event_id=eq.${topic.eventId}` };
    case "match-events":
      return { table: "match_events", event: "*", filter: `match_id=eq.${topic.matchId}` };
    case "match-reactions":
      return { table: "match_reactions", event: "*", filter: `match_id=eq.${topic.matchId}` };
  }
}

let sequence = 0;

/** A name that is unique per subscription: a repeated name would reuse an already-subscribed channel. */
function channelName(topic: RealtimeTopic): string {
  const scope = "eventId" in topic && topic.eventId ? topic.eventId : "matchId" in topic ? topic.matchId : "all";
  return `rt:${topic.kind}:${scope}:${++sequence}`;
}

/** Subscribe to changes on a topic. Returns the function that stops the subscription. */
export function subscribeToChanges<T = Record<string, unknown>>(
  target: SubscribeTarget,
  handler: (change: RealtimeChange<T>) => void,
): () => void {
  const { onStatus, ...topic } = target;
  const binding = bindingFor(topic as RealtimeTopic);
  const config: Record<string, string> = { event: binding.event, schema: "public", table: binding.table };
  if (binding.filter) config.filter = binding.filter;

  const channel = supabase
    .channel(channelName(topic as RealtimeTopic))
    .on("postgres_changes" as never, config as never, ((payload: { eventType: ChangeType; new?: T; old?: Partial<T> }) => {
      handler({ type: payload.eventType, row: payload.new ?? undefined, old: payload.old ?? undefined });
    }) as never);

  if (onStatus) {
    channel.subscribe((status: string) => onStatus(status === "SUBSCRIBED"));
  } else {
    channel.subscribe();
  }
  return () => {
    supabase.removeChannel(channel);
  };
}
