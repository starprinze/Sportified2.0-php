import { http } from "./http/client";
import { listCommentary, listReactions } from "./engagement.laravel";
import { fetchEventMatches, listPublicMatches } from "./matches.laravel";
import { listEventGallery } from "./media.laravel";
import { fetchPublicStreamsForEvent } from "./streams.laravel";
import type { RealtimeChange, RealtimeTopic, SubscribeTarget } from "./realtime.types";

// Live updates by polling. Each topic is read through the same public/permissioned endpoints the screens use, compared
// with the previous read, and reported as INSERT / UPDATE / DELETE so no screen has to change. The first read is the
// baseline and reports nothing. Polling pauses while the tab is hidden and backs off after failures.

type Row = Record<string, unknown> & { id: string };
export const POLL_MS = 8000;
export const HIDDEN_POLL_MS = 60000;
const MAX_BACKOFF_MS = 60000;

async function read(topic: RealtimeTopic): Promise<Row[]> {
  switch (topic.kind) {
    case "matches": return (topic.eventId ? await fetchEventMatches<Row>(topic.eventId) : await listPublicMatches<Row>(100));
    case "notifications": {
      const count = (await http<{ data: { count: number } }>("/me/notifications/unread-count")).data.count;
      return [{ id: "unread", count }];
    }
    case "event-photos": return listEventGallery<Row>(topic.eventId);
    case "live-streams": return (await fetchPublicStreamsForEvent(topic.eventId)) as unknown as Row[];
    case "match-events": return listCommentary<Row>(topic.matchId);
    case "match-reactions": return (await listReactions(topic.matchId)).map((r) => ({ id: `${r.client_id}:${r.emoji}`, ...r }));
  }
}

/** What changed between two reads. Exported for tests. */
export function diff(prev: Map<string, string>, rows: Row[]): { changes: Array<RealtimeChange<Row>>; next: Map<string, string> } {
  const next = new Map(rows.map((r) => [r.id, JSON.stringify(r)] as const));
  const changes: Array<RealtimeChange<Row>> = [];
  for (const r of rows) {
    const before = prev.get(r.id);
    if (before === undefined) changes.push({ type: "INSERT", row: r, old: undefined });
    else if (before !== next.get(r.id)) changes.push({ type: "UPDATE", row: r, old: JSON.parse(before) as Partial<Row> });
  }
  for (const [id, json] of prev) if (!next.has(id)) changes.push({ type: "DELETE", row: undefined, old: JSON.parse(json) as Partial<Row> });
  return { changes, next };
}

export function subscribeToChanges<T = Record<string, unknown>>(target: SubscribeTarget, handler: (change: RealtimeChange<T>) => void): () => void {
  const { onStatus, ...topic } = target;
  let prev: Map<string, string> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let failures = 0;
  let connected: boolean | null = null;

  const setConnected = (v: boolean) => { if (connected !== v) { connected = v; onStatus?.(v); } };
  const delay = () => {
    const base = typeof document !== "undefined" && document.hidden ? HIDDEN_POLL_MS : POLL_MS;
    return Math.min(base * 2 ** Math.min(failures, 3), Math.max(base, MAX_BACKOFF_MS));
  };
  const tick = async () => {
    try {
      const rows = await read(topic as RealtimeTopic);
      if (stopped) return;
      const { changes, next } = diff(prev ?? new Map(), rows);
      const first = prev === null;
      prev = next;
      failures = 0;
      setConnected(true);
      if (!first) changes.forEach((c) => handler(c as unknown as RealtimeChange<T>));
    } catch {
      if (stopped) return;
      failures += 1;
      setConnected(false);
    }
    if (!stopped) timer = setTimeout(tick, delay());
  };
  void tick();
  return () => { stopped = true; if (timer) clearTimeout(timer); };
}
