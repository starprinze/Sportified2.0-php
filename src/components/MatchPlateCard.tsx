import { memo } from "react";
import { Link } from "react-router-dom";
import { ScorePlate, StatusChip } from "@/components/system";
import { StreamLiveChip } from "@/components/StreamIndicator";

export interface MatchPlateData {
  id: string;
  event_id: string;
  round: number;
  match_number: number;
  status: "pending" | "live" | "completed" | "cancelled" | "bye";
  score_a: number | null;
  score_b: number | null;
  team_a: { name: string } | null;
  team_b: { name: string } | null;
  prediction_deadline?: string | null;
}

const LABEL: Record<MatchPlateData["status"], string> = {
  pending: "Upcoming", live: "Live", completed: "Final", cancelled: "Cancelled", bye: "Bye",
};

/** One match as a score plate that links to its tournament page. Used on the homepage and /live. */
export const MatchPlateCard = memo(function MatchPlateCard({ match, meta }: { match: MatchPlateData; meta?: string }) {
  const live = match.status === "live";
  const showScore = live || match.status === "completed";
  return (
    <Link to={`/events/${match.event_id}`} className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <ScorePlate
        teamA={match.team_a?.name ?? "TBD"}
        teamB={match.team_b?.name ?? "TBD"}
        scoreA={match.score_a}
        scoreB={match.score_b}
        meta={meta ?? `Round ${match.round} · #${match.match_number}`}
        live={live}
        upcoming={!showScore}
        className="h-full transition-colors group-hover:border-primary"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <StreamLiveChip matchId={match.id} />
              {!live && <StatusChip>{LABEL[match.status]}</StatusChip>}
            </span>
            {match.status === "pending" && match.prediction_deadline && (
              <span>Predictions close {new Date(match.prediction_deadline).toLocaleString()}</span>
            )}
          </div>
        }
      />
    </Link>
  );
});
