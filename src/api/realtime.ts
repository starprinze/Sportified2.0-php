import { supabase } from "@/integrations/supabase/client";

// Live updates. Today this wraps Supabase realtime; Phase 3 swaps it for Laravel Reverb
// without touching any screen. Handlers receive plain rows, never backend payload objects.

export type ChangeType = "INSERT" | "UPDATE" | "DELETE";

export interface RealtimeChange<T> {
  type: ChangeType;
  /** The new row (undefined for DELETE). */
  row: T | undefined;
  /** The previous row (only the key fields are guaranteed on DELETE). */
  old: Partial<T> | undefined;
}

export interface SubscribeOptions {
  /** Must be unique per live subscription (a repeated name would reuse an already-subscribed channel). */
  channel: string;
  table: string;
  event?: ChangeType | "*";
  /** Server-side row filter, e.g. `event_id=eq.123`. */
  filter?: string;
  /** Called with true once connected, false if the connection drops. */
  onStatus?: (connected: boolean) => void;
}

/** Subscribe to row changes. Returns the function that stops the subscription. */
export function subscribeToChanges<T = Record<string, unknown>>(
  opts: SubscribeOptions,
  handler: (change: RealtimeChange<T>) => void,
): () => void {
  const config: Record<string, string> = { event: opts.event ?? "*", schema: "public", table: opts.table };
  if (opts.filter) config.filter = opts.filter;

  const channel = supabase
    .channel(opts.channel)
    .on("postgres_changes" as never, config as never, ((payload: { eventType: ChangeType; new?: T; old?: Partial<T> }) => {
      handler({ type: payload.eventType, row: payload.new ?? undefined, old: payload.old ?? undefined });
    }) as never);

  if (opts.onStatus) {
    const onStatus = opts.onStatus;
    channel.subscribe((status: string) => onStatus(status === "SUBSCRIBED"));
  } else {
    channel.subscribe();
  }
  return () => {
    supabase.removeChannel(channel);
  };
}
