import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  handler: null as null | ((c: { type: string; row?: Record<string, unknown>; old?: Record<string, unknown> }) => void),
  subscribed: 0, unsubscribed: 0, queries: 0, initial: [] as string[],
}));
vi.mock("@/api/matches", () => ({ listLiveMatchIds: async () => { h.queries++; return h.initial; } }));
vi.mock("@/api/realtime", () => ({
  subscribeToChanges: (_t: unknown, cb: typeof h.handler) => { h.subscribed++; h.handler = cb; return () => { h.unsubscribed++; }; },
}));
import { useLiveMatchCount } from "./useLiveMatchCount";

beforeEach(() => { Object.assign(h, { handler: null, subscribed: 0, unsubscribed: 0, queries: 0, initial: ["a", "b"] }); });
afterEach(cleanup);

describe("useLiveMatchCount", () => {
  it("starts from one query, then tracks live matches from change events without refetching", async () => {
    const { result } = renderHook(() => useLiveMatchCount());
    await waitFor(() => expect(result.current).toBe(2));
    act(() => h.handler!({ type: "UPDATE", row: { id: "c", status: "live" } })); expect(result.current).toBe(3);
    act(() => h.handler!({ type: "UPDATE", row: { id: "c", status: "live" } })); expect(result.current).toBe(3); // score change: no double count
    act(() => h.handler!({ type: "UPDATE", row: { id: "a", status: "completed" } })); expect(result.current).toBe(2);
    act(() => h.handler!({ type: "DELETE", old: { id: "b" } })); expect(result.current).toBe(1);
    expect(h.queries).toBe(1);
  });

  it("subscribes once and stops on unmount", async () => {
    const { unmount } = renderHook(() => useLiveMatchCount());
    await waitFor(() => expect(h.subscribed).toBe(1));
    unmount();
    expect(h.unsubscribed).toBe(1);
  });
});
