import { useEffect, useState } from "react";
import { listScopedEvents } from "@/api/events";
import { fetchPredictionActivity } from "@/api/analytics";
import { useAuth } from "@/hooks/useAuth";
import { Target } from "lucide-react";
import { EmptyState, LoadingState, PageHeader, StatusChip } from "@/components/system";

interface MatchRow {
  id: string;
  round: number;
  match_number: number;
  status: string;
  event_name: string;
  predictions: number;
}

export default function OrgPredictions() {
  const { managedOrgId, isSuperAdmin } = useAuth();
  const [rows, setRows] = useState<MatchRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const evs = await listScopedEvents<{ id: string; name: string }>({
        organizationId: !isSuperAdmin ? managedOrgId : null,
      }).catch(() => []);
      const eventMap: Record<string, string> = {};
      evs.forEach((e) => { eventMap[e.id] = e.name; });
      const eventIds = Object.keys(eventMap);

      if (!eventIds.length) {
        setRows([]);
        setTotal(0);
        setLoading(false);
        return;
      }

      const { matches: matchList, counts } = await fetchPredictionActivity(eventIds).catch(() => ({ matches: [], counts: {} as Record<string, number> }));

      const built = matchList
        .map((m) => ({
          id: m.id,
          round: m.round,
          match_number: m.match_number,
          status: m.status,
          event_name: eventMap[m.event_id] ?? "Event",
          predictions: counts[m.id] ?? 0,
        }))
        .sort((a, b) => b.predictions - a.predictions);

      setRows(built);
      setTotal(Object.values(counts).reduce((a, b) => a + b, 0));
      setLoading(false);
    };
    void load();
  }, [managedOrgId, isSuperAdmin]);

  if (loading) return <LoadingState rows={4} label="Loading predictions" />;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Predictions"
        description="Fan engagement across your matches."
        actions={
          <div className="flex items-center gap-2 border border-border bg-card px-4 py-2">
            <Target className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className="font-score text-xl">{total}</span>
            <span className="text-xs text-muted-foreground">total predictions</span>
          </div>
        }
      />

      {rows.length === 0 ? (
        <EmptyState icon={<Target className="h-8 w-8" aria-hidden />} title="No predictions yet" description="Matches with predictions appear here, most popular first." />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card">
          {rows.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{m.event_name}</div>
                <div className="text-xs text-muted-foreground">Round {m.round} · Match {m.match_number}</div>
              </div>
              <StatusChip className="hidden capitalize sm:inline-flex">{m.status}</StatusChip>
              <div className="text-right">
                <div className="font-score text-lg">{m.predictions}</div>
                <div className="text-xs text-muted-foreground">predictions</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
