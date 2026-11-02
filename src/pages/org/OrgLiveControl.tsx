import { useCallback, useEffect, useRef, useState } from "react";
import { listScopedEvents } from "@/api/events";
import { completeMatch, fetchLiveControlMatches, updateMatchScore } from "@/api/matches";
import { setMatchStatus } from "@/api/matchActions";
import { subscribeToChanges } from "@/api/realtime";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LiveBadge, LoadingState, PageHeader, ScorePlate, StatusChip } from "@/components/system";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MatchTimeline } from "@/components/MatchTimeline";
import { LiveVideoManager } from "@/components/LiveVideoManager";
import { fetchManagedStreamsForEvent, type LiveStream } from "@/lib/liveStreams";
import { STREAM_STATUS_LABEL } from "@/lib/youtube";
import { Radio, RefreshCw, RotateCcw, Play, Square, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  LIVE_PHASES,
  ADMIN_OUTCOMES,
  statusMeta,
  type MatchStatus,
} from "@/lib/matchLifecycle";

interface TeamRef {
  id: string;
  name: string;
}
interface LiveMatch {
  id: string;
  round: number;
  match_number: number;
  status: string;
  score_a: number | null;
  score_b: number | null;
  team_a: TeamRef | null;
  team_b: TeamRef | null;
}

type Phase = "loading" | "ready" | "error";
type EventOpt = { id: string; name: string; sport?: string | null };

export default function OrgLiveControl() {
  const { isSuperAdmin, managedOrgId, loading } = useAuth();
  const [events, setEvents] = useState<EventOpt[]>([]);
  const [eventsPhase, setEventsPhase] = useState<Phase>("loading");
  const [eventId, setEventId] = useState("");
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [matchesPhase, setMatchesPhase] = useState<Phase>("ready");
  const [fetching, setFetching] = useState(false);
  const [active, setActive] = useState<LiveMatch | null>(null);
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");
  const [saving, setSaving] = useState(false);
  const loadedFor = useRef("");
  // Live video config per match (organizer view: includes hidden streams).
  const [streamsByMatch, setStreamsByMatch] = useState<Record<string, LiveStream>>({});

  const hasScope = isSuperAdmin || !!managedOrgId;

  const loadEvents = useCallback(async () => {
    setEventsPhase("loading");
    try {
      const list = await listScopedEvents<EventOpt>({
        organizationId: !isSuperAdmin ? managedOrgId : null,
        newestFirst: true,
        includeSport: true,
      });
      setEvents(list);
      if (list.length) setEventId((curr) => curr || list[0].id);
      setEventsPhase("ready");
    } catch {
      setEventsPhase("error");
    }
  }, [isSuperAdmin, managedOrgId]);

  useEffect(() => {
    if (loading) return;
    if (!hasScope) {
      setEventsPhase("ready");
      return;
    }
    void loadEvents();
  }, [loading, hasScope, loadEvents]);

  const load = useCallback(async () => {
    if (!eventId) return;
    setFetching(true);
    if (loadedFor.current !== eventId) setMatchesPhase("loading");
    try {
      setMatches(await fetchLiveControlMatches<LiveMatch>(eventId));
      loadedFor.current = eventId;
      setMatchesPhase("ready");
    } catch {
      // A failed refresh keeps the board as it was; only a failed first load is an error.
      if (loadedFor.current === eventId) toast.error("Could not refresh matches");
      else setMatchesPhase("error");
    }
    try {
      const list = await fetchManagedStreamsForEvent(eventId);
      setStreamsByMatch(Object.fromEntries(list.map((x) => [x.match_id, x])));
    } catch {
      /* stream info is supplementary; match controls must keep working */
    }
    setFetching(false);
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!eventId) return;
    return subscribeToChanges(
      { channel: `live-control-${eventId}`, table: "matches", filter: `event_id=eq.${eventId}` },
      () => void load(),
    );
  }, [eventId, load]);

  const openMatch = (m: LiveMatch) => {
    setActive(m);
    setScoreA(m.score_a != null ? String(m.score_a) : "");
    setScoreB(m.score_b != null ? String(m.score_b) : "");
  };

  const setStatus = async (m: LiveMatch, status: MatchStatus) => {
    setSaving(true);
    try {
      await setMatchStatus(m.id, status);
      toast.success(`Match ${status}`);
    } catch (err) {
      toast.error((err as Error).message);
    }
    setSaving(false);
    void load();
  };

  const saveScore = async () => {
    if (!active) return;
    setSaving(true);
    const a = scoreA !== "" ? Number(scoreA) : null;
    const b = scoreB !== "" ? Number(scoreB) : null;
    const payload: {
      score_a: number | null;
      score_b: number | null;
      winner_id?: string | null;
    } = { score_a: a, score_b: b };
    if (active.status === "completed") {
      payload.winner_id =
        a != null && b != null
          ? a > b
            ? active.team_a?.id
            : b > a
              ? active.team_b?.id
              : null
          : null;
    }
    try {
      await updateMatchScore(active.id, payload);
      toast.success("Score updated");
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    }
    setSaving(false);
  };

  const finishMatch = async (m: LiveMatch) => {
    const a = m.score_a ?? 0;
    const b = m.score_b ?? 0;
    const winner = a > b ? m.team_a?.id : b > a ? m.team_b?.id : null;
    try {
      await completeMatch(m.id, winner ?? null);
      toast.success("Match finished");
    } catch (err) {
      toast.error((err as Error).message);
    }
    void load();
  };

  const live = matches.filter((m) => statusMeta(m.status).tone === "live");
  const ready = matches.filter(
    (m) => (m.status === "pending" || m.status === "ready") && m.team_a && m.team_b,
  );
  const finished = matches.filter(
    (m) => m.status === "completed" || statusMeta(m.status).tone === "warn",
  );

  const header = (
    <PageHeader
      title="Live control"
      description="Set matches live, update scores and finish matches."
      actions={
        <Button variant="outline" size="sm" onClick={load} disabled={fetching || !eventId} className="gap-1.5">
          <RefreshCw className={cn("h-4 w-4", fetching && "animate-spin motion-reduce:animate-none")} aria-hidden /> Refresh
        </Button>
      }
    />
  );

  if (loading || eventsPhase === "loading") {
    return <div className="max-w-5xl">{header}<LoadingState rows={3} label="Loading live control" /></div>;
  }
  if (eventsPhase === "error") {
    return <div className="max-w-5xl">{header}<ErrorState title="Could not load events" description="Check your connection and try again." onRetry={loadEvents} /></div>;
  }
  if (!hasScope) {
    return <div className="max-w-5xl">{header}<EmptyState icon={<Radio className="h-8 w-8" aria-hidden />} title="No organization yet" description="Create an organization from your dashboard to run live matches." /></div>;
  }
  if (events.length === 0) {
    return <div className="max-w-5xl">{header}<EmptyState icon={<Radio className="h-8 w-8" aria-hidden />} title="Create an event first" description="Live control works on the matches of an event." /></div>;
  }

  const rowProps = { onOpen: openMatch, onFinish: finishMatch, onStatus: setStatus, saving };

  return (
    <div className="max-w-5xl space-y-6">
      {header}

      <div className="max-w-xs">
        <Label htmlFor="lc-event">Event</Label>
        <Select value={eventId} onValueChange={setEventId}>
          <SelectTrigger id="lc-event">
            <SelectValue placeholder="Select event…" />
          </SelectTrigger>
          <SelectContent>
            {events.map((e) => (
              <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {matchesPhase === "loading" ? (
        <LoadingState rows={3} label="Loading matches" />
      ) : matchesPhase === "error" ? (
        <ErrorState title="Could not load matches" description="Check your connection and try again." onRetry={load} />
      ) : matches.length === 0 ? (
        <EmptyState icon={<Radio className="h-8 w-8" aria-hidden />} title="No matches yet" description="Generate fixtures for this event first." />
      ) : (
        <>
          {live.length > 0 && (
            <section aria-labelledby="lc-live" className="space-y-3">
              <h2 id="lc-live" className="font-headline flex items-center gap-3 text-2xl sm:text-3xl">
                Live now <LiveBadge label={`${live.length} in play`} />
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {live.map((m) => <MatchRow key={m.id} match={m} stream={streamsByMatch[m.id]} {...rowProps} />)}
              </div>
            </section>
          )}

          {ready.length > 0 && (
            <section aria-labelledby="lc-ready" className="space-y-3">
              <h2 id="lc-ready" className="font-headline text-2xl sm:text-3xl">
                Ready to start <span className="font-score text-muted-foreground">({ready.length})</span>
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {ready.map((m) => <MatchRow key={m.id} match={m} stream={streamsByMatch[m.id]} {...rowProps} />)}
              </div>
            </section>
          )}

          {finished.length > 0 && (
            <section aria-labelledby="lc-done" className="space-y-3">
              <h2 id="lc-done" className="font-headline text-2xl sm:text-3xl">
                Finished <span className="font-score text-muted-foreground">({finished.length})</span>
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {finished.map((m) => <MatchRow key={m.id} match={m} stream={streamsByMatch[m.id]} {...rowProps} />)}
              </div>
            </section>
          )}
        </>
      )}

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {active?.team_a?.name ?? "TBD"} vs {active?.team_b?.name ?? "TBD"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
              <div>
                <Label htmlFor="lc-score-a" className="text-xs">{active?.team_a?.name}</Label>
                <Input
                  id="lc-score-a"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={scoreA}
                  onChange={(e) => setScoreA(e.target.value)}
                  className="font-score h-12 text-center text-xl"
                />
              </div>
              <div className="pb-3 font-bold text-muted-foreground" aria-hidden>–</div>
              <div>
                <Label htmlFor="lc-score-b" className="text-xs">{active?.team_b?.name}</Label>
                <Input
                  id="lc-score-b"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={scoreB}
                  onChange={(e) => setScoreB(e.target.value)}
                  className="font-score h-12 text-center text-xl"
                />
              </div>
            </div>
            <Button onClick={saveScore} disabled={saving} className="w-full">
              {saving ? "Saving…" : "Update score"}
            </Button>
            <div className="flex flex-wrap gap-2">
              {active?.status !== "live" && (
                <Button size="sm" variant="outline" onClick={() => active && setStatus(active, "live")} className="gap-1">
                  <Play className="h-3.5 w-3.5" aria-hidden /> Set live
                </Button>
              )}
              {active?.status === "live" && (
                <Button size="sm" variant="outline" onClick={() => active && finishMatch(active)} className="gap-1">
                  <Square className="h-3.5 w-3.5" aria-hidden /> Finish
                </Button>
              )}
              {active?.status === "completed" && (
                <Button size="sm" variant="outline" onClick={() => active && setStatus(active, "live")} className="gap-1">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reopen
                </Button>
              )}
            </div>
            {active && statusMeta(active.status).playable && (
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-xs font-medium">Match phase</p>
                <div className="flex flex-wrap gap-1.5">
                  {LIVE_PHASES.map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={active.status === s ? "default" : "outline"}
                      className="h-8 text-xs"
                      aria-pressed={active.status === s}
                      disabled={saving}
                      onClick={() => active && setStatus(active, s)}
                    >
                      {statusMeta(s).label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {active && (
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-xs font-medium">Administrative outcome</p>
                <div className="flex flex-wrap gap-1.5">
                  {ADMIN_OUTCOMES.map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      disabled={saving}
                      onClick={() => active && setStatus(active, s)}
                    >
                      {statusMeta(s).label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {active && (
              <div className="border-t border-border pt-3">
                <LiveVideoManager
                  key={active.id}
                  matchId={active.id}
                  matchLabel={`${active.team_a?.name ?? "TBD"} vs ${active.team_b?.name ?? "TBD"}`}
                  onChange={(next) =>
                    setStreamsByMatch((curr) => {
                      if (next) return { ...curr, [active.id]: next };
                      const { [active.id]: _removed, ...rest } = curr;
                      return rest;
                    })
                  }
                />
              </div>
            )}
            {active && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">Timeline</h3>
                <MatchTimeline matchId={active.id} isAdmin sport={events.find((e) => e.id === eventId)?.sport} />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MatchRow({
  match,
  onOpen,
  onFinish,
  onStatus,
  saving,
  stream,
}: {
  match: LiveMatch;
  onOpen: (m: LiveMatch) => void;
  onFinish: (m: LiveMatch) => void;
  onStatus: (m: LiveMatch, status: MatchStatus) => void;
  saving: boolean;
  stream?: LiveStream;
}) {
  const isLive = match.status === "live";
  const isDone = match.status === "completed";
  const teamA = match.team_a?.name ?? "TBD";
  const teamB = match.team_b?.name ?? "TBD";
  return (
    <ScorePlate
      live={isLive}
      upcoming={!isLive && !isDone}
      teamA={teamA}
      teamB={teamB}
      scoreA={match.score_a}
      scoreB={match.score_b}
      meta={`Round ${match.round} · #${match.match_number}`}
      footer={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {!isLive && <StatusChip tone={isDone ? "success" : "neutral"} className="capitalize">{match.status}</StatusChip>}
            {stream && (
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground" data-testid="row-stream-status">
                <Video className="h-3 w-3" aria-hidden /> Video: {STREAM_STATUS_LABEL[stream.status]}
                {!stream.is_enabled && " · hidden"}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" className="h-9 text-xs" onClick={() => onOpen(match)} aria-label={`${isLive ? "Update score" : isDone ? "View or reopen" : "Manage"}: ${teamA} vs ${teamB}`}>
              {isLive ? "Update score" : isDone ? "View/reopen" : "Manage"}
            </Button>
            {!isLive && !isDone && match.team_a && match.team_b && (
              <Button size="sm" className="h-9 gap-1 text-xs" onClick={() => onStatus(match, "live")} disabled={saving} aria-label={`Go live: ${teamA} vs ${teamB}`}>
                <Play className="h-3 w-3" aria-hidden /> Go live
              </Button>
            )}
            {isLive && (
              <Button size="sm" variant="outline" className="h-9 gap-1 text-xs" onClick={() => onFinish(match)} disabled={saving} aria-label={`Finish: ${teamA} vs ${teamB}`}>
                <Square className="h-3 w-3" aria-hidden /> Finish
              </Button>
            )}
          </div>
        </div>
      }
    />
  );
}
