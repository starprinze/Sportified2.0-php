import { vi } from "vitest";

// Minimal chainable Supabase double for page tests. Pages call from(table)...; the
// resolver decides what each query returns, based on the table and eq() filters.
export interface Query { table: string; filters: Array<[string, unknown]> }
type Result = { data: unknown; error?: unknown; count?: number };
let resolver: (q: Query) => Result = () => ({ data: [] });
export const setResolver = (r: (q: Query) => Result) => { resolver = r; };

function builder(table: string) {
  const q: Query = { table, filters: [] };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "delete", "neq", "order", "limit", "in", "not", "gt", "lt", "is", "or", "range"]) b[m] = () => b;
  b.eq = (c: string, v: unknown) => { q.filters.push([c, v]); return b; };
  b.single = () => Promise.resolve(resolver(q));
  b.maybeSingle = () => Promise.resolve(resolver(q));
  b.then = (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(resolver(q)).then(res, rej);
  return b;
}
const channel = { on() { return channel; }, subscribe() { return channel; } };

export const resetPasswordForEmail = vi.fn(async () => ({ error: null }));
export const supabase = {
  from: builder,
  rpc: async () => ({ data: null, error: null }),
  channel: () => channel,
  removeChannel: () => {},
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  auth: {
    resetPasswordForEmail,
    getSession: async () => ({ data: { session: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
};
