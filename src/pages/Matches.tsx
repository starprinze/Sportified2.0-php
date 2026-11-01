import { useEffect, useMemo, useState } from "react";

import { Radio } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";


import { fetchPublicStreamsForMatches, isStreamLive } from "@/lib/liveStreams";

import { LiveStreamIdsContext } from "@/lib/streamContext";
import { EmptyState, ErrorState } from "@/components/system";
import { MatchPlateCard } from "@/components/MatchPlateCard";

interface MatchItem {
  id: string;
  event_id: string;
  round: number;
  match_number: number;
  status: "pending" | "live" | "completed" | "cancelled" | "bye";
  score_a: number | null;
  score_b: number | null;
  prediction_deadline: string | null;
  team_a: { name: string } | null;
  team_b: { name: string } | null;
}

export default function Matches() {
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    supabase
      .from("matches")
      .select(
        "id,event_id,round,match_number,status,score_a,score_b,prediction_deadline,team_a:team_a_id(name),team_b:team_b_id(name)",
      )
      .in("status", ["live", "pending", "completed"])
      .order("created_at", { ascending: false })
      .limit(36)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setFailed(true);
        setMatches(((data as unknown) as MatchItem[]) ?? []);
        setLoading(false);
      });

    const channel = supabase
      .channel("matches-page")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "matches" },
        (payload) => {
          const m = payload.new as MatchItem;
          setMatches((curr) => curr.map((x) => (x.id === m.id ? { ...x, ...m } : x)));
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [reload]);

  // Match ids whose YouTube stream is enabled AND manually marked Live.
  // One batched query when the list changes; no extra subscription.
  const [liveStreamIds, setLiveStreamIds] = useState<ReadonlySet<string>>(new Set());
  const matchIdsKey = useMemo(() => matches.map((m) => m.id).join(","), [matches]);
  useEffect(() => {
    if (!matchIdsKey) return;
    let cancelled = false;
    fetchPublicStreamsForMatches(matchIdsKey.split(","))
      .then((list) => {
        if (!cancelled) setLiveStreamIds(new Set(list.filter(isStreamLive).map((x) => x.match_id)));
      })
      .catch(() => {
        /* indicators are optional */
      });
    return () => {
      cancelled = true;
    };
  }, [matchIdsKey]);

  const live = matches.filter((m) => m.status === "live");
  const upcoming = matches.filter((m) => m.status === "pending");
  const finished = matches.filter((m) => m.status === "completed");

  return (
    <LiveStreamIdsContext.Provider value={liveStreamIds}>
    <div className="container py-8 sm:py-12">
      <div className="max-w-2xl mb-8">
        <h1 className="font-headline text-4xl sm:text-5xl">Matches</h1>
        <p className="mt-2 text-muted-foreground">
          Follow live games, upcoming kickoffs, and recent results.
        </p>
      </div>

      {failed ? (
        <ErrorState description="Matches couldn't be loaded. Check your connection and try again." onRetry={() => setReload((n) => n + 1)} />
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-36 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <EmptyState title="No matches yet" description="Fixtures and live scores will appear here as soon as a tournament schedules its matches." />
      ) : (
        <div className="space-y-10">
          <Section
            title="Live now"
            icon={<Radio className="h-4 w-4 text-destructive" />}
            items={live}
            empty="No live matches right now."
          />
          <Section title="Upcoming" items={upcoming} empty="Nothing scheduled yet." />
          <Section title="Recent results" items={finished} empty="No finished matches yet." />
        </div>
      )}
    </div>
    </LiveStreamIdsContext.Provider>
  );
}

function Section({
  title,
  icon,
  items,
  empty,
}: {
  title: string;
  icon?: React.ReactNode;
  items: MatchItem[];
  empty: string;
}) {
  return (
    <div>
      <h2 className="font-headline mb-4 flex items-center gap-2 text-2xl sm:text-3xl">
        {icon}
        {title}
        <span className="font-score text-sm font-medium text-muted-foreground">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="border border-dashed border-border p-6 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((match) => (
            <MatchPlateCard key={match.id} match={match} />
          ))}
        </div>
      )}
    </div>
  );
}
