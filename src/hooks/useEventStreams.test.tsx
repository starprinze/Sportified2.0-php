import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  handler: null as null | ((c: { type: string; row?: Record<string, unknown>; old?: Record<string, unknown> }) => void),
  topics: [] as unknown[], unsubscribed: 0, list: [] as unknown[], single: null as unknown,
}));
vi.mock("@/api/realtime", () => ({
  subscribeToChanges: (t: unknown, cb: typeof h.handler) => { h.topics.push(t); h.handler = cb; return () => { h.unsubscribed++; }; },
}));
vi.mock("@/api/streams", async (orig) => {
  const real = await orig<typeof import("@/api/streams")>();
  return { ...real, fetchPublicStreamsForEvent: async () => h.list, fetchStreamForMatch: async () => h.single };
});

import { useEventStreams } from "./useEventStreams";
import { toLiveStream } from "@/api/streams";

const row = (matchId: string, vid: string, over: Record<string, unknown> = {}) => ({
  id: `s-${matchId}`, match_id: matchId, event_id: "e1", youtube_video_id: vid,
  youtube_url: `https://www.youtube.com/watch?v=${vid}`, status: "live", is_enabled: true, updated_at: "t", ...over,
});
const V1 = "aaaaaaaaaaa", V2 = "bbbbbbbbbbb";

beforeEach(() => {
  h.topics.length = 0; h.unsubscribed = 0; h.handler = null;
  h.list = [row("m1", V1), row("m2", V2, { status: "scheduled" })].map((r) => toLiveStream(r));
  h.single = null;
});
afterEach(cleanup);

describe("useEventStreams", () => {
  it("maps each stream to its own match and subscribes once, filtered to the event", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(Object.keys(result.current.streams).sort()).toEqual(["m1", "m2"]));
    expect(result.current.streams.m1.youtube_video_id).toBe(V1);
    expect(result.current.streams.m2.youtube_video_id).toBe(V2);
    expect(h.topics).toEqual([{ kind: "live-streams", eventId: "e1" }]); // subscribed once, for this event
  });

  it("applies realtime status changes without a reload", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(result.current.streams.m2).toBeDefined());
    act(() => h.handler!({ type: "UPDATE", row: row("m2", V2, { status: "live" }) }));
    expect(result.current.streams.m2.status).toBe("live");
  });

  it("drops a stream when it is disabled or deleted, and ignores malformed payloads", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(result.current.streams.m1).toBeDefined());
    act(() => h.handler!({ type: "UPDATE", row: row("m1", V1, { is_enabled: false }) }));
    expect(result.current.streams.m1).toBeUndefined();
    act(() => h.handler!({ type: "DELETE", old: { match_id: "m2" } }));
    expect(result.current.streams.m2).toBeUndefined();
    act(() => h.handler!({ type: "INSERT", row: row("m3", "bad<id") }));
    expect(result.current.streams.m3).toBeUndefined();
  });

  it("removes its channel on unmount (no leaked subscriptions)", async () => {
    const { unmount } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(h.topics).toHaveLength(1));
    unmount();
    expect(h.unsubscribed).toBe(1);
  });

  it("refreshMatch hides a stream that was disabled since page load", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(result.current.streams.m1).toBeDefined());
    h.single = toLiveStream(row("m1", V1, { is_enabled: false }));
    await act(async () => { await result.current.refreshMatch("m1"); });
    expect(result.current.streams.m1).toBeUndefined();
  });
});
