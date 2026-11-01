import { memo, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Trophy, ArrowRight, Radio, Search, Zap, Shield, Medal, Target, Network, Users, Camera, Bell, LineChart, Building2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { SPORT_PROFILES } from "@/lib/sports";
import { MatchPlateCard } from "@/components/MatchPlateCard";
import { FeatureBand, ScorePlate } from "@/components/system";

const PHOTO_BUCKET = "event-photos";

function thumbUrl(path: string | null, fallback: string) {
  if (!path) return fallback;
  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path, {
    transform: { width: 400, height: 400, resize: "cover" },
  });
  return data.publicUrl ?? fallback;
}

function sportMeta(sportId: string) {
  const p = SPORT_PROFILES[sportId];
  return { icon: p?.icon ?? "🏆", name: p?.name ?? sportId };
}

interface Event {
  id: string;
  name: string;
  sport: string;
  start_date: string;
  end_date: string;
  status: "upcoming" | "ongoing" | "completed";
}

interface MatchRow {
  id: string;
  event_id: string;
  match_number: number;
  round: number;
  status: "pending" | "live" | "completed" | "cancelled" | "bye";
  score_a: number | null;
  score_b: number | null;
  team_a: { name: string } | null;
  team_b: { name: string } | null;
}

interface LeaderRow {
  user_id: string;
  username: string | null;
  total_points: number;
}

interface Highlight {
  id: string;
  event_id: string;
  url: string;
  thumbnail_url: string | null;
  caption: string | null;
  media_type: "image" | "video" | null;
}

interface LightTeam {
  id: string;
  event_id: string;
}

interface LightMatch {
  id: string;
  event_id: string;
  status: MatchRow["status"];
}

const eventStatusBadge: Record<Event["status"], string> = {
  upcoming: "bg-accent text-accent-foreground border-transparent",
  ongoing: "bg-success/15 text-success border-success/30",
  completed: "bg-muted text-muted-foreground border-transparent",
};

const CORE_FEATURES = [
  { icon: Network, title: "Smart Fixtures & Brackets", body: "Single/double elimination, round robin, groups + knockout." },
  { icon: Radio, title: "Live Match Control", body: "Update scores and events as they happen, from courtside." },
  { icon: Zap, title: "Real-Time Scores", body: "Every score change reaches fans the instant it's made." },
  { icon: LineChart, title: "Standings & Rankings", body: "Tables recalculate automatically after every result." },
  { icon: Target, title: "Predictions & Leaderboards", body: "Fans call the score, earn points, climb the ranks." },
  { icon: Users, title: "Team & Player Management", body: "Rosters, captains and departments, kept in one place." },
  { icon: Camera, title: "Tournament Gallery", body: "Photos and highlights, organized by event." },
  { icon: Bell, title: "Notifications", body: "Kickoffs, results and upsets, delivered as they land." },
  { icon: Medal, title: "Analytics & Reports", body: "See how each tournament performed, after the final whistle." },
  { icon: Building2, title: "Multi-Organization Management", body: "Run tournaments for several departments or clubs at once." },
] as const;

export default function Index() {
  const { user, canManage } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [liveMatches, setLiveMatches] = useState<MatchRow[]>([]);
  const [upcomingMatches, setUpcomingMatches] = useState<MatchRow[]>([]);
  const [recentResults, setRecentResults] = useState<MatchRow[]>([]);
  const [topPlayers, setTopPlayers] = useState<LeaderRow[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [teamsLight, setTeamsLight] = useState<LightTeam[]>([]);
  const [matchesLight, setMatchesLight] = useState<LightMatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const matchSelect =
        "id,event_id,match_number,round,status,score_a,score_b,team_a:team_a_id(name),team_b:team_b_id(name)";

      const [evRes, liveRes, upRes, doneRes, lbRes, hlRes, teamRes, matchLightRes] =
        await Promise.all([
          supabase
            .from("events")
            .select("id,name,sport,start_date,end_date,status")
            .neq("status", "archived")
            .order("start_date", { ascending: false }),
          supabase
            .from("matches")
            .select(matchSelect)
            .eq("status", "live")
            .order("created_at", { ascending: false })
            .limit(6),
          supabase
            .from("matches")
            .select(matchSelect)
            .eq("status", "pending")
            .not("team_a_id", "is", null)
            .not("team_b_id", "is", null)
            .order("created_at", { ascending: false })
            .limit(6),
          supabase
            .from("matches")
            .select(matchSelect)
            .eq("status", "completed")
            .order("created_at", { ascending: false })
            .limit(4),
          supabase
            .from("leaderboard" as never)
            .select("user_id,username,total_points")
            .order("total_points", { ascending: false })
            .limit(5),
          supabase
            .from("event_photos")
            .select("id,event_id,url,thumbnail_url,caption,media_type")
            .order("created_at", { ascending: false })
            .limit(8),
          supabase.from("teams").select("id,event_id"),
          supabase.from("matches").select("id,event_id,status"),
        ]);

      if (cancelled) return;
      setEvents((evRes.data as Event[]) ?? []);
      setLiveMatches(((liveRes.data as unknown) as MatchRow[]) ?? []);
      setUpcomingMatches(((upRes.data as unknown) as MatchRow[]) ?? []);
      setRecentResults(((doneRes.data as unknown) as MatchRow[]) ?? []);
      setTopPlayers((lbRes.data as unknown as LeaderRow[]) ?? []);
      setHighlights(((hlRes.data as unknown) as Highlight[]) ?? []);
      setTeamsLight((teamRes.data as LightTeam[]) ?? []);
      setMatchesLight((matchLightRes.data as LightMatch[]) ?? []);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Realtime: only subscribe while there are (or might be) live matches.
  useEffect(() => {
    const channel = supabase
      .channel("home-live-matches")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "matches" },
        (payload) => {
          const m = payload.new as MatchRow;
          setLiveMatches((curr) => {
            const idx = curr.findIndex((x) => x.id === m.id);
            if (m.status === "live") {
              if (idx >= 0) {
                const copy = [...curr];
                copy[idx] = { ...copy[idx], ...m };
                return copy;
              }
              return curr;
            }
            return idx >= 0 ? curr.filter((x) => x.id !== m.id) : curr;
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const totalLive = liveMatches.length;

  // Per-event team count + completion progress, from real rows only.
  const eventStats = useMemo(() => {
    const map = new Map<string, { teams: number; total: number; done: number }>();
    for (const t of teamsLight) {
      const s = map.get(t.event_id) ?? { teams: 0, total: 0, done: 0 };
      s.teams += 1;
      map.set(t.event_id, s);
    }
    for (const m of matchesLight) {
      const s = map.get(m.event_id) ?? { teams: 0, total: 0, done: 0 };
      if (m.status !== "bye") s.total += 1;
      if (m.status === "completed") s.done += 1;
      map.set(m.event_id, s);
    }
    return map;
  }, [teamsLight, matchesLight]);

  const sportsInUse = useMemo(() => {
    const ids = Array.from(new Set(events.map((e) => e.sport)));
    return ids.sort();
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (search.trim() && !e.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
      if (sportFilter !== "all" && e.sport !== sportFilter) return false;
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      return true;
    });
  }, [events, search, sportFilter, statusFilter]);

  const createHref = user
    ? canManage
      ? "/organizer"
      : "/login?mode=signup&redirect=%2Forganizer"
    : "/login?mode=signup&redirect=%2Forganizer";

  return (
    <div>
      {/* ============================================================ HERO */}
      <FeatureBand className="border-b border-border">
        <div className="container grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.3fr_1fr] lg:py-20">
          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Multi-sport tournaments</p>
            <h1 className="font-headline text-6xl sm:text-7xl lg:text-8xl">
              <span className="block">Run.</span>
              <span className="block">Compete.</span>
              <span className="block">Follow.</span>
              <span className="block text-primary">Predict.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
              A real-time platform for creating, managing, following and experiencing sports tournaments, in every sport.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="cut focus-visible:ring-inset focus-visible:ring-offset-0">
                <Link to="/events">
                  Explore Tournaments <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to={createHref}>Create a Tournament</Link>
              </Button>
            </div>
          </div>
          {liveMatches[0] && (
            <Link to={`/events/${liveMatches[0].event_id}`} className="hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:block" aria-label="View the live match">
              <ScorePlate
                className="bg-background"
                size="lg"
                live
                teamA={liveMatches[0].team_a?.name ?? "TBD"}
                teamB={liveMatches[0].team_b?.name ?? "TBD"}
                scoreA={liveMatches[0].score_a}
                scoreB={liveMatches[0].score_b}
                meta={[sportMeta(events.find((e) => e.id === liveMatches[0].event_id)?.sport ?? "").name, events.find((e) => e.id === liveMatches[0].event_id)?.name].filter(Boolean).join(" · ")}
              />
            </Link>
          )}
        </div>
      </FeatureBand>

      {/* ============================================================ LIVE SCOREBOARD TICKER (signature element) */}
      {totalLive > 0 && (
        <section aria-label="Live scores ticker" className="border-b border-border bg-card overflow-hidden">
          <div className="flex whitespace-nowrap">
            <div className="hp-marquee-track flex items-center shrink-0">
              {[...liveMatches, ...liveMatches].map((m, i) => {
                const ev = events.find((e) => e.id === m.event_id);
                const { icon } = sportMeta(ev?.sport ?? "");
                return (
                  <Link
                    key={`${m.id}-${i}`}
                    to={`/events/${m.event_id}`}
                    className="flex items-center gap-3 px-6 py-3 border-r border-border/60 hover:bg-muted/40 transition-colors"
                  >
                    <span className="relative inline-flex h-1.5 w-1.5 shrink-0">
                      <span className="absolute inset-0 rounded-full bg-destructive animate-ping opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-destructive" />
                    </span>
                    <span className="text-base leading-none">{icon}</span>
                    <span className="text-sm font-medium">
                      {m.team_a?.name ?? "TBD"}
                      <span className="hp-score mx-2 font-semibold text-foreground">
                        {m.score_a ?? 0}–{m.score_b ?? 0}
                      </span>
                      {m.team_b?.name ?? "TBD"}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ============================================================ LIVE ACTIVITY */}
      <section className="container py-10 sm:py-14 space-y-10">
        <MatchGroup
          heading="Live Now"
          subheading="Scores update in real time as the games unfold."
          icon={Radio}
          matches={liveMatches}
          loading={loading}
          emptyText="Nothing's live right now. Check upcoming fixtures below."
          variant="live"
        />
        <MatchGroup
          heading="Upcoming"
          subheading="Get your predictions in before kickoff."
          icon={Calendar}
          matches={upcomingMatches}
          loading={loading}
          emptyText="No fixtures scheduled yet. New matches will appear here."
          variant="upcoming"
        />
        <MatchGroup
          heading="Recent Results"
          subheading="The latest final scores from across the platform."
          icon={Trophy}
          matches={recentResults}
          loading={loading}
          emptyText="No completed matches yet."
          variant="completed"
        />
      </section>

      {/* ============================================================ EXPLORE TOURNAMENTS */}
      <section id="events" className="container pb-12 sm:pb-16">
        <div className="flex items-end justify-between mb-6 gap-4 flex-wrap">
          <div>
            <h2 className="font-headline text-3xl sm:text-4xl">Explore Tournaments</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Every competition running on Sportified, in one place.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tournaments…"
              className="pl-9"
            />
          </div>
          <Select value={sportFilter} onValueChange={setSportFilter}>
            <SelectTrigger className="sm:w-48">
              <SelectValue placeholder="All sports" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sports</SelectItem>
              {sportsInUse.map((s) => {
                const { icon, name } = sportMeta(s);
                return (
                  <SelectItem key={s} value={s}>
                    {icon} {name}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="sm:w-40">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="ongoing">Ongoing</SelectItem>
              <SelectItem value="upcoming">Upcoming</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-48 rounded-md bg-muted animate-pulse" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <Card className="p-12 text-center">
            <Trophy className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
            <h3 className="font-headline text-xl sm:text-2xl mb-1">No tournaments yet</h3>
            <p className="text-muted-foreground text-sm">An organizer will publish events here soon.</p>
          </Card>
        ) : filteredEvents.length === 0 ? (
          <Card className="p-12 text-center">
            <Search className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
            <h3 className="font-headline text-xl sm:text-2xl mb-1">No matches for that search</h3>
            <p className="text-muted-foreground text-sm">Try a different name, sport or status.</p>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredEvents.map((e) => {
              const stats = eventStats.get(e.id);
              const progress = stats && stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : null;
              const { icon } = sportMeta(e.sport);
              return (
                <Link key={e.id} to={`/events/${e.id}`} className="group">
                  <Card className="p-6 h-full transition-all hover:shadow-elevated hover:-translate-y-0.5 shadow-card relative overflow-hidden">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-primary opacity-10 group-hover:opacity-20 transition-opacity"
                    />
                    <div className="flex items-start justify-between mb-4 relative">
                      <div className="grid place-items-center h-11 w-11 rounded-md bg-primary text-primary-foreground text-lg">
                        {icon}
                      </div>
                      <span
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border",
                          eventStatusBadge[e.status],
                        )}
                      >
                        {e.status}
                      </span>
                    </div>
                    <h3 className="font-headline text-xl sm:text-2xl mb-1 group-hover:text-primary transition-colors">
                      {e.name}
                    </h3>
                    <p className="text-sm text-muted-foreground mb-3">{sportMeta(e.sport).name}</p>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-4">
                      <Calendar className="h-3.5 w-3.5" />
                      {new Date(e.start_date).toLocaleDateString()} →{" "}
                      {new Date(e.end_date).toLocaleDateString()}
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {stats?.teams ?? 0} team{(stats?.teams ?? 0) === 1 ? "" : "s"}
                      </span>
                      {progress !== null && <span className="hp-score">{progress}%</span>}
                    </div>
                    {progress !== null && (
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    )}
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* ============================================================ MULTI-SPORT IDENTITY */}
      <section className="border-y border-border bg-muted/30">
        <div className="container py-10 sm:py-12">
          <div className="mb-6">
            <h2 className="font-headline text-3xl sm:text-4xl">Built for every sport</h2>
            <p className="text-muted-foreground mt-1 text-sm max-w-xl">
              Sportified isn't tuned to one game. Scoring, standings and match events adapt to
              whatever's being played.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {Object.values(SPORT_PROFILES).map((s) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-2 border border-border bg-card px-4 py-2 text-sm font-medium"
              >
                <span className="text-base leading-none">{s.icon}</span>
                {s.name}
              </span>
            ))}
            <span className="inline-flex items-center gap-2 border border-dashed border-border px-4 py-2 text-sm text-muted-foreground">
              and more
            </span>
          </div>
        </div>
      </section>

      {/* ============================================================ CORE FEATURES */}
      <section className="container py-12 sm:py-16">
        <div className="mb-8 max-w-xl">
          <h2 className="font-headline text-3xl sm:text-4xl">Everything a tournament needs</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            One platform, from the first fixture to the final whistle.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-5">
          {CORE_FEATURES.map((f) => (
            <div key={f.title} className="p-5 rounded-md border border-border bg-card shadow-card">
              <div className="grid place-items-center h-10 w-10 rounded-md bg-primary text-primary-foreground shrink-0 mb-3">
                <f.icon className="h-5 w-5" />
              </div>
              <div className="font-bold text-sm mb-1">{f.title}</div>
              <div className="text-xs text-muted-foreground leading-relaxed">{f.body}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ============================================================ FOR ORGANIZERS / FOR FANS */}
      <section className="border-t border-border bg-muted/30">
        <div className="container py-14 sm:py-16 grid lg:grid-cols-2 gap-10">
          <div>
            <Badge variant="outline" className="mb-4 uppercase tracking-wider text-[10px] font-bold">
              For organizers
            </Badge>
            <h3 className="font-headline text-xl sm:text-2xl mb-3">
              Everything you need to run a tournament.
            </h3>
            <p className="text-muted-foreground text-sm mb-6 max-w-md">
              Create tournaments, register teams, generate or manually manage fixtures, control
              live matches, manage standings, publish results and monitor the whole competition
              from one dashboard.
            </p>
            <Button asChild className="">
              <Link to={createHref}>
                Create a Tournament <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </div>
          <div>
            <Badge variant="outline" className="mb-4 uppercase tracking-wider text-[10px] font-bold">
              For fans &amp; players
            </Badge>
            <h3 className="font-headline text-xl sm:text-2xl mb-3">
              Everything happening in your tournament.
            </h3>
            <p className="text-muted-foreground text-sm mb-6 max-w-md">
              Follow matches, view fixtures, track standings, make predictions, view leaderboards,
              explore teams and follow tournament results as they land.
            </p>
            <Button asChild variant="outline">
              <Link to="/live">
                Explore Live Events <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ============================================================ PREDICTIONS */}
      <section className="container py-14 sm:py-16">
        <Card className="cut relative overflow-hidden border-0 bg-primary p-8 text-primary-foreground sm:p-10">
          <Sparkles className="absolute -right-6 -top-6 h-40 w-40 opacity-15" />
          <div className="relative grid lg:grid-cols-[1.4fr_1fr] gap-8 items-center">
            <div>
              <div className="text-xs uppercase tracking-wider opacity-80 mb-2">Predictions</div>
              <h3 className="font-headline mb-3 text-3xl sm:text-4xl">
                Predict. Earn Points. Climb the Leaderboard.
              </h3>
              <p className="text-sm sm:text-base opacity-90 max-w-lg mb-6">
                Call the score before kickoff, earn points for every correct prediction, and see
                where you land against everyone else following the tournament. It's about bragging
                rights, not betting.
              </p>
              <Button asChild variant="secondary" size="lg">
                <Link to="/predictions">
                  Start predicting <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
            {topPlayers.length > 0 && (
              <div className="bg-background/10 backdrop-blur rounded-md p-4 border border-white/15">
                <div className="text-xs uppercase tracking-wider opacity-80 mb-3 flex items-center gap-1.5">
                  <Medal className="h-3.5 w-3.5" /> Top Predictors
                </div>
                <ol className="space-y-1.5">
                  {topPlayers.map((p, i) => (
                    <li key={p.user_id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="hp-score h-6 w-6 grid place-items-center rounded-full bg-background/15 text-xs font-bold shrink-0">
                          {i + 1}
                        </span>
                        <span className="truncate font-medium">{p.username ?? "Player"}</span>
                      </span>
                      <span className="hp-score font-semibold shrink-0">{p.total_points} pts</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </Card>
      </section>

      {/* ============================================================ TRUST STRIP */}
      <section className="border-t border-border bg-muted/30">
        <div className="container py-10 grid sm:grid-cols-3 gap-6">
          <Feature icon={Radio} title="Real-time updates" body="Live scores, brackets & match events" />
          <Feature icon={Shield} title="Secure & scalable" body="Row-level security on every table" />
          <Feature icon={Camera} title="Every moment kept" body="Galleries for each tournament" />
        </div>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- Live Activity group */

function MatchGroup({
  heading,
  subheading,
  icon: Icon,
  matches,
  loading,
  emptyText,
  variant,
}: {
  heading: string;
  subheading: string;
  icon: typeof Radio;
  matches: MatchRow[];
  loading: boolean;
  emptyText: string;
  variant: "live" | "upcoming" | "completed";
}) {
  return (
    <div>
      <div className="flex items-end justify-between mb-4 gap-4 flex-wrap">
        <div>
          <h2 className="font-headline text-3xl sm:text-4xl flex items-center gap-2">
            {variant === "live" ? (
              <span className="relative inline-flex h-2.5 w-2.5">
                <span className="absolute inset-0 rounded-full bg-destructive animate-ping opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-destructive" />
              </span>
            ) : (
              <Icon className="h-5 w-5 text-primary" />
            )}
            {heading}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">{subheading}</p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/matches">
            All matches <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 rounded-md bg-muted animate-pulse" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground text-sm">{emptyText}</Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} variant={variant} />
          ))}
        </div>
      )}
    </div>
  );
}

const MatchCard = memo(function MatchCard({ match }: { match: MatchRow; variant: "live" | "upcoming" | "completed" }) {
  return <MatchPlateCard match={match} />;
});

function Feature({
  icon: Icon,
  title,
  body,
}: {
  icon: typeof Radio;
  title: string;
  body: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="grid place-items-center h-10 w-10 rounded-md bg-primary text-primary-foreground shrink-0">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <div className="font-bold text-sm">{title}</div>
        <div className="text-xs text-muted-foreground mt-0.5">{body}</div>
      </div>
    </div>
  );
}
