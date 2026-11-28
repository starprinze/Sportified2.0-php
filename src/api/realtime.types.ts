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

