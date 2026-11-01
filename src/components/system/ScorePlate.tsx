import { cn } from "@/lib/utils";
import { LiveBadge } from "./LiveBadge";

interface Props {
  teamA: string;
  teamB: string;
  scoreA: number | null | undefined;
  scoreB: number | null | undefined;
  /** Small caption: sport, tournament, round or minute. */
  meta?: string;
  live?: boolean;
  /** Show "vs" instead of a score (fixtures that haven't started). */
  upcoming?: boolean;
  size?: "md" | "lg";
  /** Optional row inside the plate (status chip, deadline, stream marker). */
  footer?: React.ReactNode;
  className?: string;
}

/** Signature scoreboard element. One of the few places the diagonal cut is used. */
export function ScorePlate({ teamA, teamB, scoreA, scoreB, meta, live, upcoming, size = "md", footer, className }: Props) {
  return (
    <div
      data-testid="score-plate"
      className={cn("cut border border-border bg-card p-4 text-card-foreground", live && "border-live/60", className)}
    >
      {(meta || live) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="truncate text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">{meta}</span>
          {live && <LiveBadge />}
        </div>
      )}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <span className="min-w-0 truncate text-sm font-bold sm:text-base" title={teamA}>{teamA}</span>
        {upcoming ? (
          <span className="px-2 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">vs</span>
        ) : (
          <span className={cn("font-score whitespace-nowrap", size === "lg" ? "text-5xl" : "text-3xl sm:text-4xl")}>
            {scoreA ?? 0}
            <span className="text-muted-foreground"> – </span>
            {scoreB ?? 0}
          </span>
        )}
        <span className="min-w-0 truncate text-right text-sm font-bold sm:text-base" title={teamB}>{teamB}</span>
      </div>
      {footer && <div className="mt-3 border-t border-border pt-3">{footer}</div>}
    </div>
  );
}
