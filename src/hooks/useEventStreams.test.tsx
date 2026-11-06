import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => {
  const state = {
    handler: null as null | ((p: Record<string, unknown>) => void),
    channels: [] as string[],
    removed: 0,
    filter: null as unknown,
    listResult: [] as unknown[],
    singleResult: null as unknown,
  };
  const channel = {
    on: (_t: string, cfg: unknown, cb: (p: Record<string, unknown>) => void) => {
      state.filter = cfg;
      state.handler = cb;
      return channel;
    },
    subscribe: () => channel,
  };
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in"]) builder[m] = () => builder;
  builder.maybeSingle = () => Promise.resolve({ data: state.singleResult, error: null });
  builder.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: state.listResult, error: null }).then(res);
  return {
    state,
    supabase: {
      from: () => builder,
      channel: (name: string) => {
        state.channels.push(name);
        return channel;
      },
      removeChannel: () => {
        state.removed += 1;
      },
    },
  };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: h.supabase }));

import { useEventStreams } from "./useEventStreams";

const row = (matchId: string, vid: string, over: Record<string, unknown> = {}) => ({
  id: `s-${matchId}`, match_id: matchId, event_id: "e1", youtube_video_id: vid,
  youtube_url: `https://www.youtube.com/watch?v=${vid}`, status: "live", is_enabled: true, updated_at: "t", ...over,
});
const V1 = "aaaaaaaaaaa", V2 = "bbbbbbbbbbb";

beforeEach(() => {
  h.state.channels.length = 0; h.state.removed = 0; h.state.handler = null;
  h.state.listResult = [row("m1", V1), row("m2", V2, { status: "scheduled" })];
  h.state.singleResult = null;
});
afterEach(cleanup);

describe("useEventStreams", () => {
  it("maps each stream to its own match and subscribes once, filtered to the event", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(Object.keys(result.current.streams).sort()).toEqual(["m1", "m2"]));
    expect(result.current.streams.m1.youtube_video_id).toBe(V1);
    expect(result.current.streams.m2.youtube_video_id).toBe(V2);
    expect(h.state.channels).toHaveLength(1); // subscribed once (channel names are generated internally)
    expect(h.state.filter).toMatchObject({ table: "live_streams", filter: "event_id=eq.e1" });
  });

  it("applies realtime status changes without a reload", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(result.current.streams.m2).toBeDefined());
    act(() => h.state.handler!({ eventType: "UPDATE", new: row("m2", V2, { status: "live" }) }));
    expect(result.current.streams.m2.status).toBe("live");
  });

  it("drops a stream when it is disabled or deleted, and ignores malformed payloads", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(result.current.streams.m1).toBeDefined());
    act(() => h.state.handler!({ eventType: "UPDATE", new: row("m1", V1, { is_enabled: false }) }));
    expect(result.current.streams.m1).toBeUndefined();
    act(() => h.state.handler!({ eventType: "DELETE", old: { match_id: "m2" } }));
    expect(result.current.streams.m2).toBeUndefined();
    act(() => h.state.handler!({ eventType: "INSERT", new: row("m3", "bad<id") }));
    expect(result.current.streams.m3).toBeUndefined();
  });

  it("removes its channel on unmount (no leaked subscriptions)", async () => {
    const { unmount } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(h.state.channels).toHaveLength(1));
    unmount();
    expect(h.state.removed).toBe(1);
  });

  it("refreshMatch hides a stream that was disabled since page load", async () => {
    const { result } = renderHook(() => useEventStreams("e1"));
    await waitFor(() => expect(result.current.streams.m1).toBeDefined());
    h.state.singleResult = row("m1", V1, { is_enabled: false });
    await act(async () => { await result.current.refreshMatch("m1"); });
    expect(result.current.streams.m1).toBeUndefined();
  });
});
