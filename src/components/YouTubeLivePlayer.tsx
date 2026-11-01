import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Play, Radio, VideoOff, Clock, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  buildEmbedUrl,
  buildWatchUrl,
  isValidVideoId,
  STREAM_STATUS_LABEL,
  type StreamStatus,
} from "@/lib/youtube";

/** How long we wait for the iframe's load event before offering the fallback. */
export const PLAYER_LOAD_TIMEOUT_MS = 15000;

interface Props {
  videoId: string;
  /** Manually-set status (NOT detected from YouTube). */
  status: StreamStatus;
  title?: string;
  className?: string;
}

const STATUS_MESSAGE: Record<Exclude<StreamStatus, "live">, string> = {
  scheduled: "This broadcast is scheduled and hasn't started yet. Check back around kickoff.",
  offline: "The broadcast is currently offline. It will return here if the organizers resume it.",
  ended: "This broadcast has ended. A recording may still be available on YouTube.",
};

/**
 * Embeds the official YouTube player for an already-validated video id.
 * - Renders nothing for an invalid id (never builds a URL from untrusted input).
 * - No autoplay / no automatic audio.
 * - Live: loads straight away. Scheduled/Ended: loads on click, so we don't pull
 *   a heavy third-party iframe for a video that may not be playable yet.
 * - Offline: message only, no iframe.
 */
export function YouTubeLivePlayer({ videoId, status, title, className }: Props) {
  const valid = isValidVideoId(videoId);
  const [started, setStarted] = useState(status === "live");
  const [loaded, setLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  // New video → fresh player state.
  useEffect(() => {
    setLoaded(false);
    setTimedOut(false);
    setStarted(status === "live");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // Once a stream has gone live, keep the iframe mounted through later status
  // changes (e.g. Live → Ended) so viewers' playback isn't reloaded under them.
  useEffect(() => {
    if (status === "live") setStarted(true);
  }, [status]);

  const showPlayer = valid && status !== "offline" && started;

  useEffect(() => {
    if (!showPlayer || loaded) return;
    const t = setTimeout(() => setTimedOut(true), PLAYER_LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [showPlayer, loaded, videoId]);

  if (!valid) return null;

  const watchUrl = buildWatchUrl(videoId);
  const label = `${title ?? "Match"} live stream`;

  return (
    <section aria-label={label} className={cn("w-full min-w-0 space-y-2", className)}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <StatusBadge status={status} />
        <a
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
        >
          Open on YouTube <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {status !== "live" && (
        <p role="status" className="text-sm text-muted-foreground">
          {STATUS_MESSAGE[status]}
        </p>
      )}

      {showPlayer ? (
        <div className="relative w-full aspect-video overflow-hidden rounded-lg bg-black">
          {!loaded && !timedOut && (
            <div
              data-testid="yt-player-loading"
              className="absolute inset-0 grid place-items-center text-sm text-white/70"
            >
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading player…
              </span>
            </div>
          )}
          {timedOut && !loaded && (
            <div
              data-testid="yt-player-unavailable"
              className="absolute inset-0 z-10 grid place-items-center bg-black/90 p-4 text-center text-white"
            >
              <div className="space-y-3 max-w-xs">
                <VideoOff className="h-7 w-7 mx-auto opacity-80" />
                <p className="text-sm">
                  The video couldn't be loaded. It may be private, restricted in your region, or have embedding
                  turned off.
                </p>
                <Button asChild size="sm" variant="secondary">
                  <a href={watchUrl} target="_blank" rel="noopener noreferrer">
                    Watch on YouTube <ExternalLink className="h-3 w-3 ml-1" />
                  </a>
                </Button>
              </div>
            </div>
          )}
          <iframe
            data-testid="yt-player-frame"
            key={videoId}
            src={buildEmbedUrl(videoId)}
            title={label}
            className="absolute inset-0 h-full w-full border-0"
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
            onLoad={() => {
              setLoaded(true);
              setTimedOut(false);
            }}
          />
        </div>
      ) : status === "offline" ? (
        <PlaceholderBox icon={<VideoOff className="h-6 w-6" />} text="Stream offline" />
      ) : (
        <div className="relative w-full aspect-video overflow-hidden rounded-lg bg-muted grid place-items-center">
          <Button variant="secondary" onClick={() => setStarted(true)}>
            <Play className="h-4 w-4 mr-1.5" />
            {status === "ended" ? "Try loading the recording" : "Load player"}
          </Button>
        </div>
      )}

      {showPlayer && (
        <p className="text-xs text-muted-foreground">
          Video not playing?{" "}
          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Watch it on YouTube
          </a>
          .
        </p>
      )}
    </section>
  );
}

function PlaceholderBox({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="w-full aspect-video rounded-lg bg-muted grid place-items-center text-muted-foreground">
      <span className="inline-flex items-center gap-2 text-sm">
        {icon} {text}
      </span>
    </div>
  );
}

export function StatusBadge({ status, className }: { status: StreamStatus; className?: string }) {
  if (status === "live") {
    return (
      <span
        data-testid="yt-live-badge"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-destructive",
          className,
        )}
      >
        <span className="relative inline-flex h-1.5 w-1.5">
          <span className="absolute inset-0 rounded-full bg-destructive opacity-75 animate-ping motion-reduce:animate-none" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-destructive" />
        </span>
        <Radio className="h-3 w-3" aria-hidden /> Live
      </span>
    );
  }
  const Icon = status === "scheduled" ? Clock : status === "ended" ? Flag : VideoOff;
  return (
    <span
      data-testid="yt-status-badge"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground",
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden /> {STREAM_STATUS_LABEL[status]}
    </span>
  );
}
