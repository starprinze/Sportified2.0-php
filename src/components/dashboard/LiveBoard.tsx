import { Link } from "react-router-dom";
import type { DashboardMatch } from "@/api/dashboards";
import { Button } from "@/components/ui/button";
import { FeatureBand, LiveBadge, ScorePlate } from "@/components/system";

const meta = (m: DashboardMatch) => [m.eventName, `Round ${m.round}`].filter(Boolean).join(" · ");

/**
 * Dark feature band at the top of a dashboard: matches in play right now, as score plates.
 * With nothing live it says so and links to where a match is started.
 */
export function LiveBoard({ matches, controlHref, count }: {
  matches: DashboardMatch[];
  controlHref: string;
  /** Total live matches; may exceed the number of plates shown. */
  count: number;
}) {
  return (
    <FeatureBand className="mb-6 p-4 sm:p-6" aria-label="Live now">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-headline text-2xl sm:text-3xl">Live now</h2>
          {count > 0 && <LiveBadge label={`${count} in play`} />}
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to={controlHref}>Open live control</Link>
        </Button>
      </div>
      {matches.length === 0 ? (
        <p className="text-sm text-muted-foreground">No matches are live. Start a match from live control and its score appears here.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {matches.map((m) => (
            <ScorePlate key={m.id} live teamA={m.teamA} teamB={m.teamB} scoreA={m.scoreA} scoreB={m.scoreB} meta={meta(m)} />
          ))}
        </div>
      )}
    </FeatureBand>
  );
}
