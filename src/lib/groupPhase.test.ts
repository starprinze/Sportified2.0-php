/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed in-memory table double */
import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-in for the two tables the group engine touches.
const db = vi.hoisted(() => ({ tables: { groups: [] as any[], matches: [] as any[] }, seq: 0 }));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: "groups" | "matches") => {
    const st: any = { op: "select", filters: [] as Array<[string, unknown]>, order: null, limit: null, single: false };
    const rows = () => db.tables[table].filter((r) => st.filters.every(([c, v]: [string, unknown]) => r[c] === v));
    const run = async () => {
      if (st.op === "insert") {
        const input = Array.isArray(st.payload) ? st.payload : [st.payload];
        const made = input.map((r: any) => ({ id: `${table}-${++db.seq}`, locked: false, ...r }));
        db.tables[table].push(...made);
        return { data: st.single ? made[0] : made, error: null };
      }
      if (st.op === "delete") {
        const gone = new Set(rows());
        db.tables[table] = db.tables[table].filter((r) => !gone.has(r));
        return { data: null, error: null };
      }
      let out = rows();
      if (st.order) out = [...out].sort((a, b) => (a[st.order.col] > b[st.order.col] ? 1 : -1) * (st.order.asc ? 1 : -1));
      if (st.limit != null) out = out.slice(0, st.limit);
      return { data: st.single ? out[0] ?? null : out, error: null, count: out.length };
    };
    const b: any = {
      select: () => b,
      insert: (p: unknown) => { st.op = "insert"; st.payload = p; return b; },
      delete: () => { st.op = "delete"; return b; },
      eq: (c: string, v: unknown) => { st.filters.push([c, v]); return b; },
      order: (col: string, o?: { ascending?: boolean }) => { st.order = { col, asc: o?.ascending !== false }; return b; },
      limit: (n: number) => { st.limit = n; return b; },
      single: () => { st.single = true; return run(); },
      then: (res: any, rej: any) => run().then(res, rej),
    };
    return b;
  };
  return { supabase: { from } };
});

import { defaultGroupCount, defaultGroupName, distributeIntoGroups, generateGroupPhase } from "@/lib/groups";
import { generateFixtures } from "@/lib/bracket";

beforeEach(() => { db.tables = { groups: [], matches: [] }; db.seq = 0; });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

describe("group sizing helpers", () => {
  it("aims for about four teams per group, never a group of one", () => {
    expect([2, 3, 4, 5, 8, 12, 16].map(defaultGroupCount)).toEqual([1, 1, 1, 2, 2, 3, 4]);
  });
  it("deals teams so group sizes differ by at most one", () => {
    const sizes = distributeIntoGroups(ids(10), 3).map((g) => g.length);
    expect(sizes.sort()).toEqual([3, 3, 4]);
  });
  it("names groups A, B, C…", () => {
    expect([0, 1, 2].map(defaultGroupName)).toEqual(["Group A", "Group B", "Group C"]);
  });
});

describe("generateGroupPhase", () => {
  it("creates groups when the event has none and builds a round robin in each", async () => {
    await generateGroupPhase("e1", ids(8));
    expect(db.tables.groups.map((g) => g.name)).toEqual(["Group A", "Group B"]);
    // 2 groups x 4 teams -> 6 fixtures each
    expect(db.tables.matches).toHaveLength(12);
    expect(db.tables.matches.every((m) => m.bracket === "group" && m.event_id === "e1")).toBe(true);
    const teamsInA = new Set(db.tables.matches.filter((m) => m.group_id === db.tables.groups[0].id).flatMap((m) => [m.team_a_id, m.team_b_id]));
    expect(teamsInA.size).toBe(4);
  });
  it("keeps the organizer's existing groups instead of creating new ones", async () => {
    db.tables.groups.push({ id: "g-mine", event_id: "e1", name: "Pool 1", sort_order: 0, qualify_count: 2 });
    await generateGroupPhase("e1", ids(4));
    expect(db.tables.groups).toHaveLength(1);
    expect(db.tables.matches).toHaveLength(6);
    expect(db.tables.matches.every((m) => m.group_id === "g-mine")).toBe(true);
  });
  it("does not use more groups than can hold two teams", async () => {
    for (const n of ["A", "B", "C"]) db.tables.groups.push({ id: `g${n}`, event_id: "e1", name: n, sort_order: 0, qualify_count: 2 });
    await generateGroupPhase("e1", ids(4)); // only 2 usable groups of 2
    expect(db.tables.matches).toHaveLength(2);
  });
  it("rejects fewer than two teams", async () => {
    await expect(generateGroupPhase("e1", ["t1"])).rejects.toThrow(/at least 2/i);
  });
});

describe("generateFixtures with the group_knockout format (the previously broken path)", () => {
  it("generates the group stage instead of throwing", async () => {
    await expect(generateFixtures("e1", ids(8), "group_knockout")).resolves.toBeUndefined();
    expect(db.tables.matches.length).toBeGreaterThan(0);
    expect(db.tables.matches.every((m) => m.bracket === "group")).toBe(true);
  });
  it("still refuses to regenerate over locked fixtures", async () => {
    db.tables.matches.push({ id: "m1", event_id: "e1", locked: true });
    await expect(generateFixtures("e1", ids(4), "group_knockout")).rejects.toThrow(/locked/i);
  });
});
