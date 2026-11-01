import { supabase } from "@/integrations/supabase/client";

const MATCH_SELECT = "id,event_id,match_number,round,status,score_a,score_b,team_a:team_a_id(name),team_b:team_b_id(name)";
const rows = <T>(data: unknown): T[] => (data as T[] | null) ?? [];

export interface HomeData<TEvent, TMatch, TLeader, TPhoto, TTeam, TMatchLight> {
  events: TEvent[];
  liveMatches: TMatch[];
  upcomingMatches: TMatch[];
  recentResults: TMatch[];
  topPlayers: TLeader[];
  highlights: TPhoto[];
  teams: TTeam[];
  matches: TMatchLight[];
}

/**
 * One round trip of everything the home page shows. Each section is independent: if one
 * query fails the others still render, as before (a failed section is simply empty).
 */
export async function fetchHomeData<TEvent = unknown, TMatch = unknown, TLeader = unknown, TPhoto = unknown, TTeam = unknown, TMatchLight = unknown>(): Promise<
  HomeData<TEvent, TMatch, TLeader, TPhoto, TTeam, TMatchLight>
> {
  const [ev, live, up, done, lb, hl, teams, matches] = await Promise.all([
    supabase.from("events").select("id,name,sport,start_date,end_date,status").neq("status", "archived").order("start_date", { ascending: false }),
    supabase.from("matches").select(MATCH_SELECT).eq("status", "live").order("created_at", { ascending: false }).limit(6),
    supabase.from("matches").select(MATCH_SELECT).eq("status", "pending").not("team_a_id", "is", null).not("team_b_id", "is", null)
      .order("created_at", { ascending: false }).limit(6),
    supabase.from("matches").select(MATCH_SELECT).eq("status", "completed").order("created_at", { ascending: false }).limit(4),
    supabase.from("leaderboard" as never).select("user_id,username,total_points").order("total_points", { ascending: false }).limit(5),
    supabase.from("event_photos").select("id,event_id,url,thumbnail_url,caption,media_type").order("created_at", { ascending: false }).limit(8),
    supabase.from("teams").select("id,event_id"),
    supabase.from("matches").select("id,event_id,status"),
  ]);
  return {
    events: rows<TEvent>(ev.data),
    liveMatches: rows<TMatch>(live.data),
    upcomingMatches: rows<TMatch>(up.data),
    recentResults: rows<TMatch>(done.data),
    topPlayers: rows<TLeader>(lb.data),
    highlights: rows<TPhoto>(hl.data),
    teams: rows<TTeam>(teams.data),
    matches: rows<TMatchLight>(matches.data),
  };
}
