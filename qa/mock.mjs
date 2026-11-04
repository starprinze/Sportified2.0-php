// In-process fake of the Supabase REST/auth/functions API, used only for visual QA.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import nodePath from "node:path";
export const REF = "aqhkiooqeocjdjyravjd";
export const HOST = `${REF}.supabase.co`;
const PNG = fs.readFileSync(nodePath.join(nodePath.dirname(fileURLToPath(import.meta.url)), "placeholder.png"));
const H = 3600e3, now = Date.now();
const iso = (h) => new Date(now + h * H).toISOString();
const D = (days) => new Date(now + days * 24 * H).toISOString().slice(0, 10);

const teamNames = ["Lions", "Eagles", "Hawks", "Bulls", "Wolves", "Sharks", "Tigers", "Falcons"];
const teams = teamNames.map((n, i) => ({ id: `t${i + 1}`, event_id: "e1", name: n, captain: ["Ada Obi", "Tunde Bello", "Chidi Eze", "Ngozi Uche", "Femi Ade", "Sade Ola", "Emeka Nwa", "Zainab Musa"][i], department: ["Engineering", "Law", "Medicine", "Arts", "Sciences", "Education", "Business", "Sports Science"][i], logo_url: null, roster: i < 2 ? "#7 Jordan Lee\n#10 Sam Patel\n#4 Kemi Ade" : null, created_at: iso(-100 + i) }));
teams.push({ id: "t9", event_id: "e2", name: "Rockets", captain: "Ife Ojo", department: "Engineering", logo_url: null, roster: null, created_at: iso(-50) }, { id: "t10", event_id: "e2", name: "Comets", captain: "Bayo Ige", department: "Law", logo_url: null, roster: null, created_at: iso(-49) });
const T = Object.fromEntries(teams.map((t) => [t.id, t]));
const ev = { e1: { name: "Delta Premier Cup" }, e2: { name: "Inter-Faculty Basketball" } };
const mk = (id, event_id, round, match_number, status, a, b, sa, sb, extra = {}) => ({
  id, event_id, round, match_number, status, team_a_id: a, team_b_id: b, score_a: sa, score_b: sb,
  winner_id: status === "completed" ? (sa > sb ? a : sb > sa ? b : null) : null, scheduled_at: extra.scheduled_at ?? null,
  venue: extra.venue ?? null, locked: false, bracket: "main", group_id: null, prediction_deadline: extra.deadline ?? null, summary: extra.summary ?? null,
  created_at: iso(-80 + match_number), result: null, leg: 1,
  team_a: a ? T[a] : null, team_b: b ? T[b] : null, winner: null, event: ev[event_id],
});
const matches = [
  mk("m1", "e1", 1, 1, "completed", "t1", "t2", 3, 1, { summary: "Lions controlled the match from the first whistle and ran out comfortable winners." }),
  mk("m2", "e1", 1, 2, "completed", "t3", "t4", 0, 2),
  mk("m3", "e1", 1, 3, "live", "t5", "t6", 1, 1, { venue: "Main Pitch" }),
  mk("m4", "e1", 1, 4, "pending", "t7", "t8", null, null, { scheduled_at: iso(5), deadline: iso(4) }),
  mk("m5", "e1", 2, 1, "pending", "t1", "t4", null, null, { scheduled_at: iso(30), deadline: iso(29) }),
  mk("m6", "e1", 2, 2, "pending", null, null, null, null),
  mk("m7", "e1", 3, 1, "pending", null, null, null, null),
  mk("m8", "e2", 1, 1, "pending", "t9", "t10", null, null, { scheduled_at: iso(48) }),
];
const users = [
  { id: "u-admin", email: "admin@sportified.test" }, { id: "u-org", email: "organizer@sportified.test" },
  { id: "u-staff", email: "staff@sportified.test" }, { id: "u-new", email: "newbie@sportified.test" },
];
const DB = {
  organizations: [
    { id: "o1", name: "Delta Sports Club", slug: "delta-sports-club-x1", description: "Weekend leagues and community cups across Delta State.", owner_id: "u-org", created_at: iso(-900) },
    { id: "o2", name: "University of Benin Sports Council", slug: "uniben-council-y2", description: null, owner_id: "u-other", created_at: iso(-700) },
  ],
  events: [
    { id: "e1", name: "Delta Premier Cup", sport: "Football", start_date: D(-3), end_date: D(10), status: "ongoing", format: "single_elim", organization_id: "o1", created_at: iso(-300) },
    { id: "e2", name: "Inter-Faculty Basketball", sport: "Basketball", start_date: D(7), end_date: D(20), status: "upcoming", format: "round_robin", organization_id: "o1", created_at: iso(-200) },
    { id: "e3", name: "University Games 2026", sport: "Athletics", start_date: D(-60), end_date: D(-50), status: "completed", format: "single_elim", organization_id: "o2", created_at: iso(-1500) },
  ],
  teams, matches,
  organization_members: [{ id: "mem1", organization_id: "o1", user_id: "u-staff", role: "staff", created_at: iso(-500) }],
  profiles: users.map((u) => ({ id: "p-" + u.id, user_id: u.id, username: { "u-admin": "Platform Admin", "u-org": "Ada Organizer", "u-staff": "Sam Staff", "u-new": null }[u.id] })),
  user_roles: [{ user_id: "u-admin", role: "admin" }],
  notifications: [
    { id: "n1", type: "match_completed", title: "Lions beat Eagles 3-1", body: "Delta Premier Cup, round 1", event_id: "e1", match_id: "m1", team_id: null, read_at: null, created_at: iso(-2) },
    { id: "n2", type: "announcement", title: "Semi-finals this weekend", body: "Gates open at 2pm. Bring your ticket confirmation.", event_id: "e1", match_id: null, team_id: null, read_at: iso(-20), created_at: iso(-26) },
    { id: "n3", type: "team_registered", title: "Rockets registered", body: null, event_id: "e2", match_id: null, team_id: "t9", read_at: iso(-40), created_at: iso(-48) },
  ],
  predictions: [
    { id: "pr1", user_id: "u-org", match_id: "m4", prediction: "team_a", created_at: iso(-1) },
    { id: "pr2", user_id: "u-staff", match_id: "m4", prediction: "team_b", created_at: iso(-3) },
    { id: "pr3", user_id: "u-admin", match_id: "m5", prediction: "team_a", created_at: iso(-4) },
    { id: "pr4", user_id: "u-org", match_id: "m1", prediction: "team_a", created_at: iso(-60), match: matches[0] },
  ],
  points: [{ user_id: "u-org", points: 10 }, { user_id: "u-org", points: 10 }],
  leaderboard: [
    { user_id: "u-org", username: "Ada Organizer", total_points: 120 }, { user_id: "u-staff", username: "Sam Staff", total_points: 90 },
    { user_id: "u-admin", username: "Platform Admin", total_points: 60 }, { user_id: "u-x", username: "Kemi A.", total_points: 40 }, { user_id: "u-y", username: "Tobi O.", total_points: 20 },
  ],
  event_leaderboard: ["u-org", "u-staff", "u-admin", "u-x"].map((id, i) => ({ event_id: "e1", user_id: id, username: ["Ada Organizer", "Sam Staff", "Platform Admin", "Kemi A."][i], total_points: 120 - i * 30, correct_predictions: 12 - i * 3 })),
  event_photos: Array.from({ length: 6 }, (_, i) => ({ id: `ph${i}`, event_id: "e1", url: `https://${HOST}/storage/v1/object/public/event-photos/e1/p${i}.png`, thumbnail_url: `e1/p${i}.png`, caption: i === 0 ? "Opening ceremony" : null, width: 400, height: 400, cloudinary_public_id: null, created_at: iso(-i), media_type: "image" })),
  live_streams: [],
  match_events: [{ id: "ev1", match_id: "m3", body: "Kick off", minute: 1, event_type: "comment", created_at: iso(-1) }],
  match_reactions: [{ emoji: "🔥", client_id: "c1", match_id: "m3" }, { emoji: "🔥", client_id: "c2", match_id: "m3" }, { emoji: "👏", client_id: "c3", match_id: "m3" }],
  app_config: [{ key: "cloudinary_cloud_name", value: "demo-cloud" }, { key: "cloudinary_upload_preset", value: "sportified_unsigned" }],
  groups: [], players: [],
};
const IDENTITY = new Set(["user_roles", "organizations", "organization_members", "profiles"]);

const adminUsersPayload = {
  users: users.map((u, i) => ({
    id: u.id, email: u.email, full_name: DB.profiles[i].username, created_at: iso(-1000 + i * 10), last_sign_in_at: iso(-i * 5), disabled: i === 3,
    roles: i === 0 ? ["admin"] : [], memberships: i === 1 ? [{ organization_id: "o1", organization_name: "Delta Sports Club", role: "owner" }] : i === 2 ? [{ organization_id: "o1", organization_name: "Delta Sports Club", role: "staff" }] : [],
    platform_role: i === 0 ? "super_admin" : i === 1 ? "org_admin" : i === 2 ? "staff" : "viewer", username: DB.profiles[i].username, banned_until: null,
  })),
  organizations: DB.organizations.map((o) => ({ id: o.id, name: o.name })),
  entries: [{ id: "a1", created_at: iso(-3), action: "role_change", actor_email: "admin@sportified.test", target_email: "staff@sportified.test", details: { from: "viewer", to: "staff" } }],
};

const parseVal = (v) => v.replace(/^"|"$/g, "");
function applyFilters(rows, sp) {
  let out = rows;
  for (const [k, v] of sp.entries()) {
    if (["select", "order", "limit", "offset", "or", "and", "on_conflict", "columns"].includes(k) || k.includes(".")) continue;
    const m = v.match(/^(not\.)?(eq|neq|in|is|ilike|gte|gt|lte|lt)\.(.*)$/s);
    if (!m) continue;
    const [, neg, op, raw] = m;
    const test = (r) => {
      const val = r[k];
      if (op === "eq") return String(val) === raw;
      if (op === "neq") return String(val) !== raw;
      if (op === "in") return raw.replace(/^\(|\)$/g, "").split(",").map(parseVal).includes(String(val));
      if (op === "is") return raw === "null" ? val == null : raw === "true" ? val === true : val === false;
      if (op === "ilike") return String(val).toLowerCase() === raw.toLowerCase().replace(/%/g, "");
      if (op === "gte") return String(val) >= raw; if (op === "gt") return String(val) > raw;
      if (op === "lte") return String(val) <= raw; if (op === "lt") return String(val) < raw;
      return true;
    };
    out = out.filter((r) => (neg ? !test(r) : test(r)));
  }
  const ord = sp.get("order");
  if (ord) for (const spec of ord.split(",").reverse()) { const [col, dir = "asc"] = spec.split("."); out = [...out].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir.startsWith("desc") ? -1 : 1)); }
  const lim = sp.get("limit"); if (lim) out = out.slice(0, +lim);
  return out;
}

/** mode: "ok" | "empty" | "error" | "slow" */
export async function handle(req, mode, persona) {
  const url = new URL(req.url()); const method = req.method(); const p = url.pathname;
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
  const json = (status, body, extra = {}) => req.respond({ status, contentType: "application/json", headers: { ...cors, ...extra }, body: JSON.stringify(body) });
  if (method === "OPTIONS") return req.respond({ status: 204, headers: cors });
  if (p.startsWith("/storage/")) return req.respond({ status: 200, contentType: "image/png", headers: cors, body: PNG });
  if (mode === "slow") await new Promise((r) => setTimeout(r, 6000));
  const me = users.find((u) => u.id === persona) ?? null;
  if (p === "/auth/v1/user") return me ? json(200, { id: me.id, email: me.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: iso(-1000) }) : json(401, { message: "no session" });
  if (p.startsWith("/auth/v1/")) return json(200, {});
  if (p.startsWith("/functions/v1/")) {
    if (mode === "error") return json(500, { error: "boom" });
    if (p.endsWith("admin-users")) return json(200, adminUsersPayload);
    return json(200, {});
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const fn = p.split("/").pop();
    if (fn === "admin_exists") return json(200, true);
    if (fn === "can_manage_event") return json(200, persona === "u-admin" || persona === "u-org");
    return json(200, false);
  }
  if (p.startsWith("/rest/v1/")) {
    const table = p.split("/").pop();
    const accept = req.headers()["accept"] ?? ""; const wantsOne = accept.includes("vnd.pgrst.object");
    if (mode === "error" && !IDENTITY.has(table)) return json(500, { message: "Internal error", code: "XX000" });
    let rows = DB[table]; if (!rows) { console.log("  [mock] unknown table", table); rows = []; }
    if (mode === "empty" && !IDENTITY.has(table)) rows = [];
    if (method !== "GET" && method !== "HEAD") return json(method === "POST" ? 201 : 200, wantsOne ? (rows[0] ?? {}) : []);
    const filtered = applyFilters(rows, url.searchParams);
    const range = { "content-range": `${filtered.length ? `0-${filtered.length - 1}` : "*"}/${filtered.length}` };
    if (method === "HEAD") return req.respond({ status: 200, headers: { ...cors, ...range } });
    if (wantsOne) return filtered.length ? json(200, filtered[0], range) : json(406, { code: "PGRST116", details: "The result contains 0 rows", hint: null, message: "JSON object requested, multiple (or no) rows returned" });
    return json(200, filtered, range);
  }
  return json(404, {});
}
export const sessionFor = (uid) => {
  const u = users.find((x) => x.id === uid); if (!u) return null;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 86400;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, exp, role: "authenticated", email: u.email })}.sig`, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: exp, user: { id: u.id, email: u.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: iso(-1000) } };
};
