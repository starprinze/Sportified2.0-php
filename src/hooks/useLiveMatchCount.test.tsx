import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => {
  const s = { handler: null as null | ((p: Record<string, unknown>) => void), channels: 0, removed: 0, initial: [] as { id: string }[], queries: 0 };
  const channel = { on: (_t: string, _c: unknown, cb: (p: Record<string, unknown>) => void) => { s.handler = cb; return channel; }, subscribe: () => channel };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "limit"]) b[m] = () => b;
  b.then = (res: (v: unknown) => unknown) => { s.queries++; return Promise.resolve({ data: s.initial }).then(res); };
  return { s, supabase: { from: () => b, channel: () => { s.channels++; return channel; }, removeChannel: () => { s.removed++; } } };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: h.supabase }));
import { useLiveMatchCount } from "./useLiveMatchCount";

beforeEach(() => { Object.assign(h.s, { handler: null, channels: 0, removed: 0, initial: [{ id: "a" }, { id: "b" }], queries: 0 }); });
afterEach(cleanup);

describe("useLiveMatchCount", () => {
  it("starts from one query, then tracks live matches from realtime payloads without refetching", async () => {
    const { result } = renderHook(() => useLiveMatchCount());
    await waitFor(() => expect(result.current).toBe(2));
    act(() => h.s.handler!({ eventType: "UPDATE", new: { id: "c", status: "live" } })); expect(result.current).toBe(3);
    act(() => h.s.handler!({ eventType: "UPDATE", new: { id: "c", status: "live" } })); expect(result.current).toBe(3); // score change: no double count
    act(() => h.s.handler!({ eventType: "UPDATE", new: { id: "a", status: "completed" } })); expect(result.current).toBe(2);
    act(() => h.s.handler!({ eventType: "DELETE", old: { id: "b" } })); expect(result.current).toBe(1);
    expect(h.s.queries).toBe(1);
  });
  it("uses a single channel and removes it on unmount", async () => {
    const { unmount } = renderHook(() => useLiveMatchCount());
    await waitFor(() => expect(h.s.channels).toBe(1));
    unmount(); expect(h.s.removed).toBe(1);
  });
});
