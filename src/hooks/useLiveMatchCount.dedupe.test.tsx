import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

// Reproduces supabase-js: channel(topic) returns the SAME object for a repeated
// topic, and adding callbacks after subscribe() throws. This crashed the whole
// app (blank page) when two components used the hook at once.
const h = vi.hoisted(() => {
  const registry = new Map<string, { subscribed: boolean; on: (...a: unknown[]) => unknown; subscribe: () => unknown }>();
  const channel = (name: string) => {
    const existing = registry.get(name);
    if (existing) return existing;
    const ch = {
      subscribed: false,
      on() { if (ch.subscribed) throw new Error(`cannot add \`postgres_changes\` callbacks for realtime:${name} after \`subscribe()\`.`); return ch; },
      subscribe() { ch.subscribed = true; return ch; },
    };
    registry.set(name, ch);
    return ch;
  };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "limit"]) b[m] = () => b;
  b.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: [] }).then(res);
  return { registry, supabase: { from: () => b, channel, removeChannel: () => {} } };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: h.supabase }));
import { useLiveMatchCount } from "./useLiveMatchCount";

function Twice() { useLiveMatchCount(); useLiveMatchCount(); return <p>ok</p>; }
afterEach(() => { cleanup(); h.registry.clear(); });

describe("useLiveMatchCount: two simultaneous uses must not collide", () => {
  it("does not throw and opens a distinct channel per use", () => {
    const { getByText } = render(<Twice />);
    expect(getByText("ok")).toBeInTheDocument();
    expect(h.registry.size).toBe(2);
  });
});
