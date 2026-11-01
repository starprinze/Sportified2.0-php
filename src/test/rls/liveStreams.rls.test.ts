// @vitest-environment node
/**
 * Authorization tests for public.live_streams, run against a REAL Postgres
 * (PGlite / WASM) with real roles and real RLS enforcement.
 *
 * What is real here:
 *   - supabase/migrations/20261014090000_live_streams.sql, executed verbatim
 *   - has_role / is_super_admin / can_manage_org / can_manage_event, extracted
 *     from the project's own migration files (so they can't drift)
 * What is stubbed (minimal, just enough for the helpers to run):
 *   - auth.uid() (reads request.jwt.claim.sub, as Supabase does), the anon /
 *     authenticated roles, and slim organizations / organization_members /
 *     events / matches tables.
 * It does NOT test Supabase Realtime delivery or PostgREST itself.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS = join(process.cwd(), "supabase", "migrations");

function extractFunction(name: string): string {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  let found: string | null = null;
  for (const f of files) {
    const sql = readFileSync(join(MIGRATIONS, f), "utf8");
    const re = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\s*\\(`, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(sql))) {
      const asIdx = sql.indexOf("AS $$", m.index);
      const end = sql.indexOf("$$;", asIdx + 5);
      if (asIdx !== -1 && end !== -1) found = sql.slice(m.index, end + 3);
    }
  }
  if (!found) throw new Error(`Function public.${name} not found in migrations`);
  return found;
}

// ids
const U = {
  superAdmin: "00000000-0000-0000-0000-0000000000a1",
  ownerA: "00000000-0000-0000-0000-0000000000a2",
  organizerA: "00000000-0000-0000-0000-0000000000a3",
  staffA: "00000000-0000-0000-0000-0000000000a4",
  viewerA: "00000000-0000-0000-0000-0000000000a5",
  organizerB: "00000000-0000-0000-0000-0000000000b1",
  nobody: "00000000-0000-0000-0000-0000000000c1",
};
const ORG_A = "10000000-0000-0000-0000-00000000000a";
const ORG_B = "10000000-0000-0000-0000-00000000000b";
const EV_A = "20000000-0000-0000-0000-00000000000a";
const EV_B = "20000000-0000-0000-0000-00000000000b";
const M_A1 = "30000000-0000-0000-0000-0000000000a1";
const M_A2 = "30000000-0000-0000-0000-0000000000a2";
const M_A3 = "30000000-0000-0000-0000-0000000000a3";
const M_B1 = "30000000-0000-0000-0000-0000000000b1";
const VID = "dQw4w9WgXcQ";
const VID2 = "abcdefghijk";
const url = (id: string) => `https://www.youtube.com/watch?v=${id}`;

let db: PGlite;

type Actor = { role: "anon" | "authenticated"; uid: string | null };
const anon: Actor = { role: "anon", uid: null };
const auth = (uid: string): Actor => ({ role: "authenticated", uid });

/** Run a callback as a given Supabase-style actor. */
async function as<T>(actor: Actor, fn: () => Promise<T>): Promise<T> {
  await db.exec(`SET ROLE ${actor.role}`);
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [actor.uid ?? ""]);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await db.query(`SELECT set_config('request.jwt.claim.sub', '', false)`);
  }
}

const insertStream = (matchId: string, extra: Record<string, unknown> = {}) => {
  const f = { youtube_video_id: VID, youtube_url: url(VID), status: "scheduled", is_enabled: true, ...extra };
  const cols = ["match_id", ...Object.keys(f)];
  const vals = [matchId, ...Object.values(f)];
  return db.query<Record<string, string>>(
    `INSERT INTO public.live_streams (${cols.join(",")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`,
    vals,
  );
};

const resetStreams = () => db.exec(`DELETE FROM public.live_streams`);
const visibleIds = async (actor: Actor) =>
  as(actor, async () => (await db.query<{ match_id: string }>(`SELECT match_id FROM public.live_streams ORDER BY match_id`)).rows.map((r) => r.match_id));

beforeAll(async () => {
  db = new PGlite();

  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);

    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
    CREATE TYPE public.org_role AS ENUM ('organizer', 'staff', 'viewer');
    CREATE TABLE public.user_roles (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
    CREATE TABLE public.organizations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, owner_id uuid);
    CREATE TABLE public.organization_members (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
      user_id uuid NOT NULL, role public.org_role NOT NULL DEFAULT 'viewer',
      UNIQUE (organization_id, user_id));
    CREATE TABLE public.events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id uuid REFERENCES public.organizations(id), name text NOT NULL);
    CREATE TABLE public.matches (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
      match_number int NOT NULL, round int NOT NULL,
      status text NOT NULL DEFAULT 'pending', score_a int, score_b int);

    -- matches are world-readable in the real schema; the stream trigger relies on that.
    ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Matches are viewable by everyone" ON public.matches FOR SELECT USING (true);
    GRANT SELECT ON public.matches TO anon, authenticated;

    CREATE PUBLICATION supabase_realtime;
  `);

  // The project's real authorization helpers, straight from its migrations.
  for (const fn of ["has_role", "is_super_admin", "can_manage_org", "can_manage_event"]) {
    await db.exec(extractFunction(fn));
  }

  // The migration under test, verbatim.
  await db.exec(readFileSync(join(MIGRATIONS, "20261014090000_live_streams.sql"), "utf8"));

  await db.exec(`
    INSERT INTO auth.users (id) VALUES
      ('${U.superAdmin}'),('${U.ownerA}'),('${U.organizerA}'),('${U.staffA}'),('${U.viewerA}'),('${U.organizerB}'),('${U.nobody}');
    INSERT INTO public.user_roles (user_id, role) VALUES ('${U.superAdmin}', 'admin');
    INSERT INTO public.organizations (id, name, owner_id) VALUES
      ('${ORG_A}', 'Org A', '${U.ownerA}'), ('${ORG_B}', 'Org B', '${U.organizerB}');
    INSERT INTO public.organization_members (organization_id, user_id, role) VALUES
      ('${ORG_A}', '${U.organizerA}', 'organizer'),
      ('${ORG_A}', '${U.staffA}', 'staff'),
      ('${ORG_A}', '${U.viewerA}', 'viewer'),
      ('${ORG_B}', '${U.organizerB}', 'organizer');
    INSERT INTO public.events (id, organization_id, name) VALUES
      ('${EV_A}', '${ORG_A}', 'Event A'), ('${EV_B}', '${ORG_B}', 'Event B');
    INSERT INTO public.matches (id, event_id, match_number, round, status, score_a, score_b) VALUES
      ('${M_A1}', '${EV_A}', 1, 1, 'live', 2, 1),
      ('${M_A2}', '${EV_A}', 2, 1, 'pending', NULL, NULL),
      ('${M_A3}', '${EV_A}', 3, 1, 'pending', NULL, NULL),
      ('${M_B1}', '${EV_B}', 1, 1, 'pending', NULL, NULL);
  `);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("who can add a stream", () => {
  it("Super Admin can manage streams platform-wide (any organization)", async () => {
    await resetStreams();
    await as(auth(U.superAdmin), async () => {
      expect((await insertStream(M_A1)).rows).toHaveLength(1);
      expect((await insertStream(M_B1)).rows).toHaveLength(1);
    });
  });

  it("organization owner can add a stream for their own event", async () => {
    await resetStreams();
    await as(auth(U.ownerA), async () => expect((await insertStream(M_A1)).rows).toHaveLength(1));
  });

  it("organizer member can add a stream for their own organization's match", async () => {
    await resetStreams();
    await as(auth(U.organizerA), async () => expect((await insertStream(M_A1)).rows).toHaveLength(1));
  });

  it("staff can add a stream (same permission level the app already gives staff for matches)", async () => {
    await resetStreams();
    await as(auth(U.staffA), async () => expect((await insertStream(M_A1)).rows).toHaveLength(1));
  });

  it("a viewer-role member cannot", async () => {
    await resetStreams();
    await as(auth(U.viewerA), async () => {
      await expect(insertStream(M_A1)).rejects.toMatchObject({ code: "42501" });
    });
    expect(await visibleIds(auth(U.superAdmin))).toEqual([]);
  });

  it("a signed-in user with no membership cannot", async () => {
    await resetStreams();
    await as(auth(U.nobody), async () => {
      await expect(insertStream(M_A1)).rejects.toMatchObject({ code: "42501" });
    });
  });

  it("a signed-out visitor cannot (no write privilege at all)", async () => {
    await resetStreams();
    await as(anon, async () => {
      await expect(insertStream(M_A1)).rejects.toMatchObject({ code: "42501" });
    });
  });

  it("an organizer of another organization cannot attach a stream to this organization's match", async () => {
    await resetStreams();
    await as(auth(U.organizerB), async () => {
      await expect(insertStream(M_A1)).rejects.toMatchObject({ code: "42501" });
    });
    expect(await visibleIds(auth(U.superAdmin))).toEqual([]);
  });

  it("cross-org spoofing fails: a forged event_id is overwritten from the match, so RLS still rejects", async () => {
    await resetStreams();
    await as(auth(U.organizerB), async () => {
      // Claim the row belongs to B's event while targeting A's match.
      await expect(insertStream(M_A1, { event_id: EV_B })).rejects.toMatchObject({ code: "42501" });
    });
  });

  it("event_id is always derived from the match and created_by is stamped from the caller", async () => {
    await resetStreams();
    await as(auth(U.organizerB), async () => {
      const { rows } = await insertStream(M_B1, { event_id: EV_A, created_by: U.superAdmin });
      expect(rows[0].event_id).toBe(EV_B);
      expect(rows[0].created_by).toBe(U.organizerB);
    });
  });
});

describe("who can update / remove a stream", () => {
  beforeAll(async () => {
    await resetStreams();
    await as(auth(U.organizerA), async () => {
      await insertStream(M_A1, { status: "live" });
    });
  });

  it("an organizer of another organization cannot update it (0 rows affected, data unchanged)", async () => {
    await as(auth(U.organizerB), async () => {
      const r = await db.query(`UPDATE public.live_streams SET status = 'ended', is_enabled = false WHERE match_id = $1`, [M_A1]);
      expect(r.affectedRows).toBe(0);
    });
    const row = (await db.query<{ status: string; is_enabled: boolean }>(`SELECT status, is_enabled FROM public.live_streams WHERE match_id = $1`, [M_A1])).rows[0];
    expect(row).toEqual({ status: "live", is_enabled: true });
  });

  it("an organizer of another organization cannot delete it", async () => {
    await as(auth(U.organizerB), async () => {
      const r = await db.query(`DELETE FROM public.live_streams WHERE match_id = $1`, [M_A1]);
      expect(r.affectedRows).toBe(0);
    });
    expect((await db.query(`SELECT 1 FROM public.live_streams WHERE match_id = $1`, [M_A1])).rows).toHaveLength(1);
  });

  it("a viewer-role member, a non-member and an anonymous visitor cannot update or delete it", async () => {
    for (const actor of [auth(U.viewerA), auth(U.nobody)]) {
      await as(actor, async () => {
        expect((await db.query(`UPDATE public.live_streams SET status = 'offline' WHERE match_id = $1`, [M_A1])).affectedRows).toBe(0);
        expect((await db.query(`DELETE FROM public.live_streams WHERE match_id = $1`, [M_A1])).affectedRows).toBe(0);
      });
    }
    await as(anon, async () => {
      await expect(db.query(`UPDATE public.live_streams SET status = 'offline'`)).rejects.toMatchObject({ code: "42501" });
      await expect(db.query(`DELETE FROM public.live_streams`)).rejects.toMatchObject({ code: "42501" });
    });
    expect((await db.query<{ status: string }>(`SELECT status FROM public.live_streams`)).rows[0].status).toBe("live");
  });

  it("an authorized organizer can replace the URL, change status and enable/disable; updated_at changes", async () => {
    const before = (await db.query<{ updated_at: string }>(`SELECT updated_at FROM public.live_streams WHERE match_id = $1`, [M_A1])).rows[0].updated_at;
    await new Promise((r) => setTimeout(r, 15));
    await as(auth(U.staffA), async () => {
      const r = await db.query<{ youtube_video_id: string; status: string; is_enabled: boolean; updated_at: string }>(
        `UPDATE public.live_streams SET youtube_video_id = $2, youtube_url = $3, status = 'ended', is_enabled = false
         WHERE match_id = $1 RETURNING *`,
        [M_A1, VID2, url(VID2)],
      );
      expect(r.rows).toHaveLength(1);
      expect(r.rows[0]).toMatchObject({ youtube_video_id: VID2, status: "ended", is_enabled: false });
      expect(new Date(r.rows[0].updated_at).getTime()).toBeGreaterThan(new Date(before).getTime());
    });
  });

  it("a stream cannot be re-pointed at another match (including another organization's)", async () => {
    await as(auth(U.superAdmin), async () => {
      await expect(db.query(`UPDATE public.live_streams SET match_id = $1`, [M_B1])).rejects.toMatchObject({ code: "23514" });
      await expect(db.query(`UPDATE public.live_streams SET match_id = $1`, [M_A2])).rejects.toMatchObject({ code: "23514" });
    });
  });

  it("created_by and created_at cannot be rewritten", async () => {
    const orig = (await db.query<{ created_by: string; created_at: string }>(`SELECT created_by, created_at FROM public.live_streams WHERE match_id = $1`, [M_A1])).rows[0];
    await as(auth(U.organizerA), async () => {
      const r = await db.query<{ created_by: string; created_at: string }>(
        `UPDATE public.live_streams SET created_by = $2, created_at = now() - interval '5 years' WHERE match_id = $1 RETURNING created_by, created_at`,
        [M_A1, U.nobody],
      );
      expect(r.rows[0].created_by).toBe(orig.created_by);
      expect(new Date(r.rows[0].created_at).getTime()).toBe(new Date(orig.created_at).getTime());
    });
  });

  it("an authorized organizer can remove it", async () => {
    await as(auth(U.ownerA), async () => {
      expect((await db.query(`DELETE FROM public.live_streams WHERE match_id = $1`, [M_A1])).affectedRows).toBe(1);
    });
  });
});

describe("who can read what (public playback restrictions)", () => {
  beforeAll(async () => {
    await resetStreams();
    // Event A: one enabled, one disabled.  Event B: one disabled.
    await as(auth(U.superAdmin), async () => {
      await insertStream(M_A1, { is_enabled: true, status: "live" });
      await insertStream(M_A2, { is_enabled: false });
      await insertStream(M_B1, { is_enabled: false });
    });
  });

  it("signed-out viewers see only ENABLED streams", async () => {
    expect(await visibleIds(anon)).toEqual([M_A1]);
  });

  it("signed-in non-managers see only enabled streams too", async () => {
    expect(await visibleIds(auth(U.nobody))).toEqual([M_A1]);
    expect(await visibleIds(auth(U.viewerA))).toEqual([M_A1]);
  });

  it("managers additionally see their own event's disabled streams — and nothing from other organizations", async () => {
    expect((await visibleIds(auth(U.organizerA))).sort()).toEqual([M_A1, M_A2].sort());
    expect((await visibleIds(auth(U.organizerB))).sort()).toEqual([M_A1, M_B1].sort()); // M_A1 is enabled=public
  });

  it("Super Admin sees everything", async () => {
    expect((await visibleIds(auth(U.superAdmin))).sort()).toEqual([M_A1, M_A2, M_B1].sort());
  });

  it("disabling a stream hides it from the public immediately", async () => {
    await as(auth(U.organizerA), async () => {
      await db.query(`UPDATE public.live_streams SET is_enabled = false WHERE match_id = $1`, [M_A1]);
    });
    expect(await visibleIds(anon)).toEqual([]);
    await as(auth(U.organizerA), async () => {
      await db.query(`UPDATE public.live_streams SET is_enabled = true WHERE match_id = $1`, [M_A1]);
    });
    expect(await visibleIds(anon)).toEqual([M_A1]);
  });
});

describe("integrity enforced by the database itself", () => {
  const sa = auth(U.superAdmin);
  const run = (matchId: string, extra: Record<string, unknown>) => as(sa, () => insertStream(matchId, extra));

  it("only one stream per match", async () => {
    await resetStreams();
    await run(M_A1, {});
    await expect(run(M_A1, { youtube_video_id: VID2, youtube_url: url(VID2) })).rejects.toMatchObject({ code: "23505" });
  });

  it("rejects malformed video ids even if the client skipped validation", async () => {
    await resetStreams();
    for (const bad of ["short", "has space!!", "x<script>alert", "dQw4w9WgXcQextra"]) {
      await expect(run(M_A1, { youtube_video_id: bad, youtube_url: url(bad) })).rejects.toMatchObject({ code: "23514" });
    }
  });

  it("rejects a stored URL that isn't the canonical watch URL for the stored id (no arbitrary URLs / HTML)", async () => {
    await resetStreams();
    for (const bad of [
      "https://evil.example.com/watch?v=" + VID,
      `https://www.youtube.com/watch?v=${VID2}`, // mismatched id
      `<iframe src="https://www.youtube.com/embed/${VID}"></iframe>`,
      `javascript:alert(1)`,
    ]) {
      await expect(run(M_A1, { youtube_url: bad })).rejects.toMatchObject({ code: "23514" });
    }
  });

  it("rejects an unknown status", async () => {
    await resetStreams();
    await expect(run(M_A1, { status: "paused" })).rejects.toMatchObject({ code: "23514" });
  });

  it("rejects a stream for a match that doesn't exist", async () => {
    await expect(run("30000000-0000-0000-0000-00000000dead", {})).rejects.toMatchObject({ code: "23503" });
  });

  it("new streams are hidden by default until explicitly enabled", async () => {
    await resetStreams();
    await as(sa, async () => {
      const r = await db.query<{ is_enabled: boolean; status: string }>(
        `INSERT INTO public.live_streams (match_id, youtube_video_id, youtube_url) VALUES ($1,$2,$3) RETURNING is_enabled, status`,
        [M_A1, VID, url(VID)],
      );
      expect(r.rows[0]).toEqual({ is_enabled: false, status: "scheduled" });
    });
  });
});

describe("stream lifecycle is independent of match lifecycle", () => {
  const matchSnapshot = async () =>
    (await db.query(`SELECT id, status, score_a, score_b FROM public.matches ORDER BY id`)).rows;

  it("adding, changing, enabling/disabling and removing a stream never alters any match, score or status", async () => {
    await resetStreams();
    const before = await matchSnapshot();
    await as(auth(U.organizerA), async () => {
      await insertStream(M_A1, { status: "live" });
      await db.query(`UPDATE public.live_streams SET status = 'ended' WHERE match_id = $1`, [M_A1]);
      await db.query(`UPDATE public.live_streams SET is_enabled = false WHERE match_id = $1`, [M_A1]);
      await db.query(`DELETE FROM public.live_streams WHERE match_id = $1`, [M_A1]);
    });
    expect(await matchSnapshot()).toEqual(before);
  });

  it("score updates and match status changes (finish / reopen / cancel) leave the stream untouched", async () => {
    await resetStreams();
    await as(auth(U.organizerA), async () => {
      await insertStream(M_A1, { status: "live" });
    });
    const snap = async () => (await db.query(`SELECT * FROM public.live_streams`)).rows;
    const before = await snap();

    await db.exec(`UPDATE public.matches SET score_a = 5, score_b = 4 WHERE id = '${M_A1}'`);
    await db.exec(`UPDATE public.matches SET status = 'completed' WHERE id = '${M_A1}'`);
    await db.exec(`UPDATE public.matches SET status = 'live' WHERE id = '${M_A1}'`);
    await db.exec(`UPDATE public.matches SET status = 'cancelled' WHERE id = '${M_A1}'`);

    expect(await snap()).toEqual(before); // incl. updated_at: nothing wrote to the stream
    await db.exec(`UPDATE public.matches SET status = 'live', score_a = 2, score_b = 1 WHERE id = '${M_A1}'`); // restore
  });

  it("a stream is only removed together with its match when the match row is hard-deleted (FK cascade)", async () => {
    await resetStreams();
    await db.exec(`INSERT INTO public.matches (id, event_id, match_number, round) VALUES ('30000000-0000-0000-0000-0000000000f1', '${EV_A}', 9, 9)`);
    await as(auth(U.superAdmin), async () => {
      await insertStream("30000000-0000-0000-0000-0000000000f1");
    });
    await db.exec(`DELETE FROM public.matches WHERE id = '30000000-0000-0000-0000-0000000000f1'`);
    expect((await db.query(`SELECT 1 FROM public.live_streams`)).rows).toHaveLength(0);
  });
});

describe("structure", () => {
  it("has the match-uniqueness constraint and an event_id index", async () => {
    const idx = (await db.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE tablename = 'live_streams'`)).rows.map((r) => r.indexname);
    expect(idx).toContain("live_streams_event_id_idx");
    expect(idx).toContain("live_streams_match_id_key");
  });

  it("has RLS enabled and is published to realtime with full replica identity", async () => {
    const rls = (await db.query<{ relrowsecurity: boolean; relreplident: string }>(
      `SELECT relrowsecurity, relreplident FROM pg_class WHERE oid = 'public.live_streams'::regclass`,
    )).rows[0];
    expect(rls.relrowsecurity).toBe(true);
    expect(rls.relreplident).toBe("f");
    const pub = (await db.query(`SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'live_streams'`)).rows;
    expect(pub).toHaveLength(1);
  });

  it("matches and events retain their original (world-readable) access — the migration didn't alter them", async () => {
    await as(anon, async () => {
      expect((await db.query(`SELECT 1 FROM public.matches`)).rows.length).toBeGreaterThan(0);
    });
  });
});
