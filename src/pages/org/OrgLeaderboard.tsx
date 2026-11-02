import { useCallback, useEffect, useState } from "react";
import { listScopedEvents } from "@/api/events";
import { fetchEventLeaderboard } from "@/api/predictions";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RefreshCw, Crown, Award } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { EmptyState, LoadingState, PageHeader, StatusChip } from "@/components/system";

interface Row {
  user_id: string;
  username: string;
  total_points: number;
  correct_predictions: number;
}

export default function OrgLeaderboard() {
  const { isSuperAdmin, managedOrgId, loading } = useAuth();
  const [events, setEvents] = useState<{ id: string; name: string }[]>([]);
  const [eventId, setEventId] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!isSuperAdmin && !managedOrgId) return;
    listScopedEvents({ organizationId: !isSuperAdmin ? managedOrgId : null, newestFirst: true })
      .catch(() => [] as { id: string; name: string }[])
      .then((list) => {
        setEvents(list);
        if (list.length && !eventId) setEventId(list[0].id);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, managedOrgId, loading]);

  const load = useCallback(async () => {
    if (!eventId) return;
    setFetching(true);
    try {
      setRows((await fetchEventLeaderboard(eventId)) as unknown as Row[]);
    } catch (err) {
      toast.error((err as Error).message);
    }
    setFetching(false);
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Leaderboard"
        description="Prediction rankings for the selected event."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={fetching || !eventId} className="gap-1">
            <RefreshCw className={cn("h-4 w-4", fetching && "animate-spin")} aria-hidden /> Refresh
          </Button>
        }
      />

      <Select value={eventId} onValueChange={setEventId}>
        <SelectTrigger className="w-full max-w-xs" aria-label="Event">
          <SelectValue placeholder="Select event…" />
        </SelectTrigger>
        <SelectContent>
          {events.map((e) => (
            <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {fetching ? (
        <LoadingState rows={4} label="Loading rankings" />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Award className="h-8 w-8" aria-hidden />} title="No points yet" description="Rankings appear as predictions are scored." />
      ) : (
        <ol className="divide-y divide-border border border-border bg-card">
          {rows.map((r, i) => (
            <li key={r.user_id} className={cn("flex items-center gap-4 px-4 py-3", i === 0 && "bg-accent/40")}>
              <span className="font-score flex w-8 shrink-0 items-center justify-center text-sm text-muted-foreground">
                {i === 0 ? <Crown className="h-4 w-4 text-primary" aria-label="First place" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.username}</span>
                <span className="text-xs text-muted-foreground">{r.correct_predictions} correct</span>
              </span>
              <StatusChip tone={i < 3 ? "primary" : undefined}><span className="font-score">{r.total_points}</span> pts</StatusChip>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
