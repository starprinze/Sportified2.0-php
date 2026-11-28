import { http } from "./http/client";
import { listEventGallery } from "./media.laravel";
import { uiStatus, type MatchDto, type Page } from "./matches.laravel.shared";
import type { HomeData, HomeSection } from "./home.types";

// Home page on the Laravel backend: public endpoints only, each section independent so one failure does not blank the page.

const brief = (m: MatchDto) => ({ id: m.id, event_id: m.event_id, match_number: m.match_number, round: m.round, status: uiStatus(m), score_a: m.score_a, score_b: m.score_b, team_a: { name: m.team_a?.name ?? null }, team_b: { name: m.team_b?.name ?? null } });
const matches = async (status: string | undefined, limit: number) => (await http<Page<MatchDto>>("/matches", { query: { ...(status ? { status } : {}), limit } })).data;

export async function fetchHomeData<TEvent = unknown, TMatch = unknown, TLeader = unknown, TPhoto = unknown, TTeam = unknown, TMatchLight = unknown>(): Promise<
  HomeData<TEvent, TMatch, TLeader, TPhoto, TTeam, TMatchLight>
> {
  const settle = <T>(p: Promise<T>) => p.then((v) => ({ v, ok: true as const }), () => ({ v: undefined, ok: false as const }));
  const [ev, live, up, done, all] = await Promise.all([
    settle(http<Page<{ id: string; name: string; sport: string; start_date: string; end_date: string; status: string; teams_count?: number }>>("/events", { query: { per_page: 100 } })),
    settle(matches("live", 6)), settle(matches("upcoming", 6)), settle(matches("finished", 4)), settle(matches(undefined, 100)),
  ]);
  const events = ev.v?.data ?? [];
  // Highlights: the newest gallery items of the first few events. A failure here only hides the strip.
  const gal = await settle(Promise.all(events.slice(0, 3).map((e) => listEventGallery<{ created_at?: string }>(e.id, 4).catch(() => []))));
  const highlights = (gal.v ?? []).flat().slice(0, 8);
  const failed: HomeSection[] = [];
  if (!ev.ok) failed.push("events", "teams");
  if (!live.ok) failed.push("live");
  if (!up.ok) failed.push("upcoming");
  if (!done.ok) failed.push("results");
  if (!all.ok) failed.push("matches");
  if (!gal.ok) failed.push("highlights");
  return {
    failed,
    events: events as unknown as TEvent[],
    liveMatches: (live.v ?? []).map(brief) as unknown as TMatch[],
    upcomingMatches: (up.v ?? []).filter((m) => m.team_a && m.team_b).map(brief) as unknown as TMatch[],
    recentResults: (done.v ?? []).map(brief) as unknown as TMatch[],
    topPlayers: [] as TLeader[], // leaderboards are per event by design; there is no global list
    highlights: highlights as unknown as TPhoto[],
    teams: events.flatMap((e) => Array.from({ length: e.teams_count ?? 0 }, (_, i) => ({ id: `${e.id}:${i}`, event_id: e.id }))) as unknown as TTeam[],
    matches: (all.v ?? []).map((m) => ({ id: m.id, event_id: m.event_id, status: uiStatus(m) })) as unknown as TMatchLight[],
  };
}
