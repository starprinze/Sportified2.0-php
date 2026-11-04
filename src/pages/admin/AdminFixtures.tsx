import { useCallback, useEffect, useRef, useState } from "react";
import { listFixtureEvents } from "@/api/events";
import { downloadExportedFile, exportEventFile, generateMatchSummary } from "@/api/exports";
import { fetchEventMatches, setMatchSummary, setPredictionDeadline } from "@/api/matches";
import { listEventTeamIds, listEventTeamNames } from "@/api/teams";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusChip } from "@/components/system";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Sparkles, RotateCcw, FileDown, FileText, Wand2, Clock, Plus, Lock, Unlock, ArrowLeftRight, Trash2, MapPin, Pencil } from "lucide-react";
import {
  generateFixtures,
  resetFixtures,
  submitScore,
  startMatch,
  finishMatch,
  reopenMatch,
  cancelMatch,
  createManualMatch,
  updateFixture,
  swapHomeAway,
  deleteFixture,
  setFixtureLock,
  type FixtureFormat,
} from "@/lib/bracket";
import { BracketView, MatchRow } from "@/components/BracketView";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { computeStandings } from "@/lib/standings";
import { getSportProfile } from "@/lib/sports";
import { StandingsTable } from "@/components/StandingsTable";
import { GroupManager } from "@/components/GroupManager";
import { errMsg } from "@/lib/errors";

/** Match row plus the optional columns this screen reads (they are not part of the shared MatchRow type). */
type FixtureMatch = MatchRow & {
  summary?: string | null;
  locked?: boolean;
  venue?: string | null;
  scheduled_at?: string | null;
  prediction_deadline?: string | null;
};

interface Event { id: string; name: string; format: FixtureFormat; sport?: string }
interface TeamOpt { id: string; name: string }

export default function AdminFixtures() {
  const { isSuperAdmin, managedOrgId } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [teams, setTeams] = useState<TeamOpt[]>([]);
  const [showEditor, setShowEditor] = useState(false);
  const [scoringMatch, setScoringMatch] = useState<MatchRow | null>(null);
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [summaryView, setSummaryView] = useState<FixtureMatch | null>(null);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [savingSummary, setSavingSummary] = useState(false);
  const [eventsPhase, setEventsPhase] = useState<"loading" | "ready" | "error">("loading");
  const [matchesPhase, setMatchesPhase] = useState<"loading" | "ready" | "error">("ready");
  const loadedFor = useRef("");

  const loadEvents = useCallback(async () => {
    setEventsPhase("loading");
    try {
      const list = await listFixtureEvents<Event>(!isSuperAdmin ? managedOrgId : null);
      setEvents(list);
      setEventId((curr) => curr || list[0]?.id || "");
      setEventsPhase("ready");
    } catch {
      setEventsPhase("error");
    }
  }, [isSuperAdmin, managedOrgId]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const currentEvent = events.find((e) => e.id === eventId);

  const load = useCallback(async () => {
    if (!eventId) { setMatches([]); setTeams([]); setMatchesPhase("ready"); return; }
    if (loadedFor.current !== eventId) setMatchesPhase("loading");
    try {
      const [data, teamData] = await Promise.all([
        fetchEventMatches<MatchRow>(eventId),
        listEventTeamNames<TeamOpt>(eventId),
      ]);
      setMatches(data);
      setTeams(teamData);
      loadedFor.current = eventId;
      setMatchesPhase("ready");
    } catch {
      // A failed refresh after an edit keeps the screen as it was; only a failed first load is an error.
      if (loadedFor.current === eventId) toast.error("Could not refresh fixtures");
      else setMatchesPhase("error");
    }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  const handleGenerate = async () => {
    if (!eventId || !currentEvent) return;
    if (matches.length && !confirm("This wipes existing fixtures. Continue?")) return;
    setBusy(true);
    try {
      const teamIds = await listEventTeamIds(eventId).catch(() => [] as string[]);
      if (teamIds.length < 2) throw new Error("Register at least 2 teams first");
      await generateFixtures(eventId, teamIds, currentEvent.format ?? "single_elim");
      toast.success("Fixtures generated");
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!eventId || !confirm("Clear all fixtures for this event?")) return;
    try {
      await resetFixtures(eventId);
      toast.success("Cleared");
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const openScore = (m: MatchRow) => {
    setScoringMatch(m);
    setScoreA(m.score_a?.toString() ?? "");
    setScoreB(m.score_b?.toString() ?? "");
  };

  const saveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoringMatch) return;
    try {
      await submitScore(scoringMatch.id, parseInt(scoreA), parseInt(scoreB));
      toast.success("Score saved · match marked Live");
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const handleStart = async () => {
    if (!scoringMatch) return;
    try {
      await startMatch(scoringMatch.id);
      toast.success("Match started");
      setScoringMatch(null);
      load();
    } catch (err) { toast.error(errMsg(err)); }
  };

  const handleFinish = async () => {
    if (!scoringMatch) return;
    if (!confirm("Finish this match? Predictions will finalise and points awarded.")) return;
    try {
      const a = scoreA === "" ? undefined : parseInt(scoreA);
      const b = scoreB === "" ? undefined : parseInt(scoreB);
      await finishMatch(scoringMatch.id, a, b);
      toast.success("Match finished · points awarded");
      setScoringMatch(null);
      load();
    } catch (err) { toast.error(errMsg(err)); }
  };

  const handleReopen = async () => {
    if (!scoringMatch) return;
    if (!confirm("Reopen this match for editing?")) return;
    try {
      await reopenMatch(scoringMatch.id);
      toast.success("Match reopened");
      setScoringMatch(null);
      load();
    } catch (err) { toast.error(errMsg(err)); }
  };

  const handleCancel = async () => {
    if (!scoringMatch) return;
    if (!confirm("Cancel this match?")) return;
    try {
      await cancelMatch(scoringMatch.id);
      toast.success("Match cancelled");
      setScoringMatch(null);
      load();
    } catch (err) { toast.error(errMsg(err)); }
  };

  const handleExport = async (kind: "pdf" | "excel" | "csv" | "docx") => {
    if (!eventId) return;
    setExporting(true);
    try {
      downloadExportedFile(await exportEventFile(eventId, kind));
      toast.success(`${kind.toUpperCase()} downloaded`);
    } catch (err) {
      toast.error(errMsg(err, "Export failed"));
    } finally {
      setExporting(false);
    }
  };

  const generateSummary = async (m: MatchRow) => {
    setAiBusy(m.id);
    try {
      const generated = await generateMatchSummary(m.id);
      toast.success("Summary generated");
      setSummaryView({ ...m, summary: generated.summary } as FixtureMatch);
      load();
    } catch (err) {
      toast.error(errMsg(err, "Summary failed"));
    } finally {
      setAiBusy(null);
    }
  };

  const sportProfile = getSportProfile(currentEvent?.sport);
  const standings = computeStandings(matches, sportProfile);
  const showStandings =
    currentEvent?.format === "round_robin" || currentEvent?.format === "league";

  if (eventsPhase !== "ready") {
    return (
      <div className="max-w-6xl">
        <PageHeader title="Fixtures and scores" description="Generate brackets, edit fixtures and record results." />
        {eventsPhase === "loading" ? (
          <LoadingState rows={3} label="Loading events" />
        ) : (
          <ErrorState title="Could not load events" description="Check your connection and try again." onRetry={loadEvents} />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl">
      <PageHeader title="Fixtures and scores" description="Generate brackets, edit fixtures and record results." />

      {events.length === 0 ? (
        <EmptyState icon={<Sparkles className="h-8 w-8" aria-hidden />} title="Create an event first" description="Fixtures are generated for an event's registered teams." />
      ) : (
      <>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px]">
          <Label htmlFor="fx-event">Event</Label>
          <Select value={eventId} onValueChange={setEventId}>
            <SelectTrigger id="fx-event"><SelectValue placeholder="Select event" /></SelectTrigger>
            <SelectContent>
              {events.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={handleGenerate} disabled={busy || !eventId} className="gap-1.5">
          <Sparkles className="h-4 w-4" aria-hidden /> {busy ? "Generating…" : "Generate fixtures"}
        </Button>
        {eventId && (
          <Button variant={showEditor ? "secondary" : "outline"} onClick={() => setShowEditor((v) => !v)} aria-pressed={showEditor} className="gap-1.5">
            <Pencil className="h-4 w-4" aria-hidden /> {showEditor ? "Hide editor" : "Fixture editor"}
          </Button>
        )}
        {matches.length > 0 && (
          <>
            <Button variant="outline" onClick={handleReset} className="gap-1.5">
              <RotateCcw className="h-4 w-4" aria-hidden /> Reset
            </Button>
            <Button variant="outline" onClick={() => handleExport("pdf")} disabled={exporting} className="gap-1.5">
              <FileText className="h-4 w-4" aria-hidden /> PDF
            </Button>
            <Button variant="outline" onClick={() => handleExport("excel")} disabled={exporting} className="gap-1.5">
              <FileDown className="h-4 w-4" aria-hidden /> Excel
            </Button>
            <Button variant="outline" onClick={() => handleExport("csv")} disabled={exporting} className="gap-1.5">
              <FileDown className="h-4 w-4" aria-hidden /> CSV
            </Button>
            <Button variant="outline" onClick={() => handleExport("docx")} disabled={exporting} className="gap-1.5">
              <FileText className="h-4 w-4" aria-hidden /> DOCX
            </Button>
          </>
        )}
      </div>

      {showEditor && (
        <>
          <GroupManager
            eventId={eventId}
            teams={teams}
            matches={matches}
            profile={sportProfile}
            onChanged={load}
          />
          <FixtureEditor
            eventId={eventId}
            matches={matches}
            teams={teams}
            onChanged={load}
          />
        </>
      )}

      {matchesPhase === "loading" ? (
        <LoadingState rows={3} label="Loading fixtures" />
      ) : matchesPhase === "error" ? (
        <ErrorState title="Could not load fixtures" description="Check your connection and try again." onRetry={load} />
      ) : matches.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-8 w-8" aria-hidden />}
          title="No fixtures yet"
          description={`Generate fixtures to build the ${(currentEvent?.format ?? "bracket").replace(/_/g, " ")}.`}
          action={eventId && !busy ? { label: "Generate fixtures", onClick: handleGenerate } : undefined}
        />
      ) : (
        <>
          {showStandings && (
            <section aria-labelledby="standings" className="mb-6 border border-border bg-card p-4">
              <h2 id="standings" className="font-headline mb-3 text-2xl">Standings</h2>
              <StandingsTable rows={standings} profile={sportProfile} />
            </section>
          )}
          <BracketView matches={matches} onScoreClick={openScore} />

          {/* Prediction deadlines for upcoming matches */}
          {matches.some((m) => m.status === "pending" && m.team_a_id && m.team_b_id) && (
            <section aria-labelledby="deadlines" className="mt-6 border border-border bg-card p-4">
              <h2 id="deadlines" className="font-headline mb-1 flex items-center gap-2 text-2xl">
                <Clock className="h-4 w-4" aria-hidden /> Prediction deadlines
              </h2>
              <p className="text-xs text-muted-foreground mb-3">
                Set when predictions close for each upcoming match. Leave empty to allow predictions until the score is recorded.
              </p>
              <div className="space-y-2">
                {matches
                  .filter((m) => m.status === "pending" && m.team_a_id && m.team_b_id)
                  .map((m) => (
                    <DeadlineRow key={m.id} match={m} onSaved={load} />
                  ))}
              </div>
            </section>
          )}

          {/* Per-match AI summary list for completed matches */}
          {matches.some((m) => m.status === "completed") && (
            <section aria-labelledby="recaps" className="mt-6 border border-border bg-card p-4">
              <h2 id="recaps" className="font-headline mb-3 text-2xl">AI match recaps</h2>
              <div className="space-y-2">
                {matches.filter((m) => m.status === "completed").map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-0">
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="truncate">
                        {m.team_a?.name} <span className="font-score text-muted-foreground">{m.score_a}</span>
                        {" – "}
                        <span className="font-score text-muted-foreground">{m.score_b}</span> {m.team_b?.name}
                      </div>
                      <button
                        className="text-xs text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => {
                          setSummaryView(m);
                          setSummaryDraft((m as FixtureMatch).summary ?? "");
                        }}
                      >
                        {(m as FixtureMatch).summary ? "View / edit recap" : "Write recap"}
                      </button>

                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => generateSummary(m)}
                      disabled={aiBusy === m.id}
                    >
                      <Wand2 className="mr-1 h-3.5 w-3.5" aria-hidden />
                      {aiBusy === m.id ? "Writing…" : (m as FixtureMatch).summary ? "Regenerate" : "Generate recap"}
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      </>
      )}

      <Dialog open={!!scoringMatch} onOpenChange={(o) => !o && setScoringMatch(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Match control · <span className="capitalize">{scoringMatch?.status}</span>
            </DialogTitle>
            {scoringMatch && (
              <DialogDescription>
                {scoringMatch.team_a?.name} vs {scoringMatch.team_b?.name}
              </DialogDescription>
            )}
          </DialogHeader>
          {scoringMatch && (
            <form onSubmit={saveScore} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="score-a">{scoringMatch.team_a?.name}</Label>
                  <Input id="score-a" type="number" min={0} inputMode="numeric" className="font-score" value={scoreA} onChange={(e) => setScoreA(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="score-b">{scoringMatch.team_b?.name}</Label>
                  <Input id="score-b" type="number" min={0} inputMode="numeric" className="font-score" value={scoreB} onChange={(e) => setScoreB(e.target.value)} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Saving the score keeps the match <strong>Live</strong>. Click <strong>Finish match</strong> only when full-time — that's when predictions finalise and points are awarded.
              </p>
              <DialogFooter className="flex-wrap gap-2 sm:gap-2">
                {scoringMatch.status === "pending" && (
                  <Button type="button" variant="outline" onClick={handleStart}>
                    Start match
                  </Button>
                )}
                {scoringMatch.status !== "completed" && scoringMatch.status !== "cancelled" && (
                  <>
                    <Button type="submit" variant="secondary">
                      Save score
                    </Button>
                    <Button type="button" onClick={handleFinish}>
                      Finish match
                    </Button>
                  </>
                )}
                {scoringMatch.status === "completed" && (
                  <Button type="button" variant="outline" onClick={handleReopen}>
                    Reopen
                  </Button>
                )}
                {scoringMatch.status !== "cancelled" && scoringMatch.status !== "completed" && (
                  <Button type="button" variant="ghost" className="text-destructive" onClick={handleCancel}>
                    Cancel match
                  </Button>
                )}
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!summaryView} onOpenChange={(o) => !o && setSummaryView(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Match recap</DialogTitle>
            {summaryView && (
              <DialogDescription>
                {summaryView.team_a?.name} {summaryView.score_a} – {summaryView.score_b} {summaryView.team_b?.name}
              </DialogDescription>
            )}
          </DialogHeader>
          <Textarea
            aria-label="Match recap"
            value={summaryDraft}
            onChange={(e) => setSummaryDraft(e.target.value)}
            placeholder="Write a recap of the match — key plays, MVP, turning points…"
            rows={8}
          />
          <DialogFooter className="gap-2">
            {summaryView && (summaryView as FixtureMatch).summary && (
              <Button
                variant="outline"
                onClick={async () => {
                  if (!summaryView) return;
                  if (!confirm("Clear the saved recap?")) return;
                  setSavingSummary(true);
                  const error = await setMatchSummary(summaryView.id, null).then(() => null, (e: Error) => e);
                  setSavingSummary(false);
                  if (error) return toast.error(error.message);
                  toast.success("Recap cleared");
                  setSummaryView(null);
                  setSummaryDraft("");
                  load();
                }}
              >
                Clear
              </Button>
            )}
            <Button
              disabled={savingSummary}
              onClick={async () => {
                if (!summaryView) return;
                setSavingSummary(true);
                const error = await setMatchSummary(summaryView.id, summaryDraft.trim() || null).then(() => null, (e: Error) => e);
                setSavingSummary(false);
                if (error) return toast.error(error.message);
                toast.success("Recap saved");
                setSummaryView(null);
                load();
              }}
             
            >
              {savingSummary ? "Saving…" : "Save recap"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 16);
}

function DeadlineRow({ match, onSaved }: { match: MatchRow; onSaved: () => void }) {
  const [value, setValue] = useState<string>(toLocalInput((match as FixtureMatch).prediction_deadline));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const iso = value ? new Date(value).toISOString() : null;
    const error = await setPredictionDeadline(match.id, iso).then(() => null, (e: Error) => e);
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Deadline saved");
      onSaved();
    }
  };

  return (
    <div className="flex items-center gap-2 flex-wrap py-2 border-b border-border last:border-0">
      <div className="text-sm flex-1 min-w-[180px] truncate">
        {match.team_a?.name} <span className="text-muted-foreground">vs</span> {match.team_b?.name}
      </div>
      <Input
        type="datetime-local"
        aria-label={`Prediction deadline for ${match.team_a?.name ?? "team A"} vs ${match.team_b?.name ?? "team B"}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-9 w-auto text-sm"
      />
      <Button size="sm" variant="outline" onClick={save} disabled={saving}>
        {saving ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

// ============================================================================
// Manual fixture editor (Phase 2)
// ============================================================================

function FixtureEditor({
  eventId,
  matches,
  teams,
  onChanged,
}: {
  eventId: string;
  matches: MatchRow[];
  teams: TeamOpt[];
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);

  const addFixture = async () => {
    if (!eventId) return;
    setAdding(true);
    try {
      const maxRound = matches.reduce((m, x) => Math.max(m, x.round ?? 1), 1);
      await createManualMatch(eventId, { round: maxRound });
      toast.success("Fixture added");
      onChanged();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setAdding(false);
    }
  };

  const rounds = Array.from(new Set(matches.map((m) => m.round ?? 1))).sort((a, b) => a - b);

  return (
    <section aria-labelledby="fx-editor" className="mb-6 border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="fx-editor" className="font-headline flex items-center gap-2 text-2xl">
            <Pencil className="h-4 w-4" aria-hidden /> Fixture editor
          </h2>
          <p className="text-xs text-muted-foreground">
            Set teams, venue and kick-off time. Lock a fixture to protect it from regeneration.
          </p>
        </div>
        <Button size="sm" onClick={addFixture} disabled={adding || !eventId}>
          <Plus className="h-4 w-4 mr-1" /> Add fixture
        </Button>
      </div>

      {matches.length === 0 ? (
        <p className="text-sm text-muted-foreground py-6 text-center">
          No fixtures yet. Add one manually or generate them.
        </p>
      ) : (
        <div className="space-y-5">
          {rounds.map((r) => (
            <div key={r}>
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                Round {r}
              </div>
              <div className="space-y-2">
                {matches
                  .filter((m) => (m.round ?? 1) === r)
                  .map((m) => (
                    <FixtureRow key={m.id} match={m} teams={teams} onChanged={onChanged} />
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function FixtureRow({
  match,
  teams,
  onChanged,
}: {
  match: MatchRow;
  teams: TeamOpt[];
  onChanged: () => void;
}) {
  const locked = (match as FixtureMatch).locked as boolean;
  const [venue, setVenue] = useState<string>((match as FixtureMatch).venue ?? "");
  const [when, setWhen] = useState<string>(toLocalInput((match as FixtureMatch).scheduled_at));
  const [busy, setBusy] = useState(false);
  const editable = !locked && match.status !== "completed";

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      onChanged();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const changeTeam = (slot: "team_a_id" | "team_b_id", value: string) =>
    run(() => updateFixture(match.id, { [slot]: value === "none" ? null : value }), "Team updated");

  const saveDetails = () =>
    run(
      () =>
        updateFixture(match.id, {
          venue: venue.trim() || null,
          scheduled_at: when ? new Date(when).toISOString() : null,
        }),
      "Fixture saved",
    );

  return (
    <div className="space-y-2 border border-border p-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Select
          value={match.team_a_id ?? "none"}
          onValueChange={(v) => changeTeam("team_a_id", v)}
          disabled={!editable || busy}
        >
          <SelectTrigger className="h-9 w-[150px]" aria-label="Team A"><SelectValue placeholder="Team A" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">— TBD —</SelectItem>
            {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 shrink-0"
          disabled={!editable || busy}
          onClick={() => run(() => swapHomeAway(match.id), "Home/away swapped")}
          title="Swap home/away"
          aria-label="Swap home and away"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </Button>
        <Select
          value={match.team_b_id ?? "none"}
          onValueChange={(v) => changeTeam("team_b_id", v)}
          disabled={!editable || busy}
        >
          <SelectTrigger className="h-9 w-[150px]" aria-label="Team B"><SelectValue placeholder="Team B" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">— TBD —</SelectItem>
            {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <StatusChip className="ml-auto capitalize">{match.status}</StatusChip>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[160px]">
          <MapPin className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            className="h-9 pl-8"
            aria-label="Venue"
            placeholder="Venue"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            disabled={!editable || busy}
          />
        </div>
        <Input
          type="datetime-local"
          aria-label="Kick-off time"
          className="h-9 w-auto"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          disabled={!editable || busy}
        />
        <Button size="sm" variant="outline" onClick={saveDetails} disabled={!editable || busy}>
          Save
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9"
          disabled={busy}
          onClick={() => run(() => setFixtureLock(match.id, !locked), locked ? "Unlocked" : "Locked")}
          title={locked ? "Unlock fixture" : "Lock fixture"}
          aria-label={locked ? "Unlock fixture" : "Lock fixture"}
        >
          {locked ? <Lock className="h-4 w-4 text-primary" /> : <Unlock className="h-4 w-4" />}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 text-destructive"
          disabled={locked || busy}
          onClick={() => {
            if (confirm("Delete this fixture?")) run(() => deleteFixture(match.id), "Fixture deleted");
          }}
          title="Delete fixture"
          aria-label="Delete fixture"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
