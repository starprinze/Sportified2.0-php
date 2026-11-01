import { useContext } from "react";
import { Video } from "lucide-react";
import { LiveStreamIdsContext } from "@/lib/streamContext";

/** Subtle "stream is live" chip for match cards. A saved URL alone never shows
 *  it — callers only put a match id in the set when status === "live". */
export function StreamLiveChip({ matchId }: { matchId: string }) {
  const ids = useContext(LiveStreamIdsContext);
  if (!ids.has(matchId)) return null;
  return (
    <span
      data-testid="stream-live-chip"
      title="Live video available"
      className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-destructive"
    >
      <Video className="h-3 w-3" aria-hidden />
      <span className="sr-only">Live video available</span>
      <span aria-hidden>Video</span>
    </span>
  );
}
