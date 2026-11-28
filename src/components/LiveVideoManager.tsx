import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { YouTubeLivePlayer, StatusBadge } from "@/components/YouTubeLivePlayer";
import {
  fetchStreamForMatch,
  removeStream,
  saveStream,
  toStreamError,
  type LiveStream,
} from "@/lib/liveStreams";
import {
  isParseFail,
  isParseOk,
  parseYouTubeUrl,
  STREAM_STATUSES,
  STREAM_STATUS_LABEL,
  isStreamStatus,
  type StreamStatus,
} from "@/lib/youtube";

interface Props {
  matchId: string;
  matchLabel: string;
  /** Lets the parent keep its own indicators in sync. */
  onChange?: (stream: LiveStream | null) => void;
}

/**
 * Organizer UI for attaching a YouTube video to ONE match.
 * Visibility of this component is a convenience only — writes are authorized by
 * the server (organisation membership and permission), so a non-manager's save is rejected server-side.
 * Stream status is set by hand; Sportified does not detect YouTube's live state.
 */
export function LiveVideoManager({ matchId, matchLabel, onChange }: Props) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stream, setStream] = useState<LiveStream | null>(null);
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<StreamStatus>("scheduled");
  const [enabled, setEnabled] = useState(true);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const applyToForm = useCallback((s: LiveStream | null) => {
    setStream(s);
    setUrl(s?.youtube_url ?? "");
    setStatus(s?.status ?? "scheduled");
    setEnabled(s ? s.is_enabled : true);
    setTouched(false);
    setShowPreview(false);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      applyToForm(await fetchStreamForMatch(matchId));
    } catch (e) {
      setLoadError(toStreamError(e).message);
    } finally {
      setLoading(false);
    }
  }, [matchId, applyToForm]);

  useEffect(() => {
    load();
  }, [load]);

  const parsed = useMemo(() => (url.trim() ? parseYouTubeUrl(url) : null), [url]);
  const urlError = touched && url.trim() === "" ? "Paste a YouTube video link." : parsed && isParseFail(parsed) ? parsed.message : null;

  const dirty =
    !stream ||
    (parsed && isParseOk(parsed) ? parsed.normalizedUrl !== stream.youtube_url : url !== stream.youtube_url) ||
    status !== stream.status ||
    enabled !== stream.is_enabled;

  const handleSave = async () => {
    setTouched(true);
    const check = parseYouTubeUrl(url);
    if (isParseFail(check)) return; // inline error is shown
    setSaving(true);
    try {
      const saved = await saveStream({ matchId, url, status, isEnabled: enabled, existing: stream });
      applyToForm(saved);
      onChange?.(saved);
      toast.success(stream ? "Live video updated" : "Live video added");
    } catch (e) {
      const err = toStreamError(e);
      toast.error(err.message);
      // Out-of-date or vanished record: show the latest instead of overwriting.
      if (err.code === "conflict" || err.code === "not_found" || err.code === "duplicate") {
        await load();
        try {
          onChange?.(await fetchStreamForMatch(matchId));
        } catch {
          /* parent will refresh on its own */
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!stream) return;
    setRemoving(true);
    try {
      await removeStream(stream.id);
      applyToForm(null);
      onChange?.(null);
      toast.success("Live video removed. The match and its score are unchanged.");
    } catch (e) {
      const err = toStreamError(e);
      toast.error(err.message);
      if (err.code === "not_found") await load();
    } finally {
      setRemoving(false);
      setConfirmOpen(false);
    }
  };

  const idBase = `lv-${matchId}`;

  return (
    <div className="space-y-3" data-testid="live-video-manager">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-sm font-semibold flex items-center gap-1.5">
          <Video className="h-4 w-4" /> Live video
        </h3>
        {stream && (
          <div className="flex items-center gap-2">
            <StatusBadge status={stream.status} />
            <span className="text-[11px] font-medium text-muted-foreground">
              {stream.is_enabled ? "Visible to viewers" : "Hidden from viewers"}
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2" data-testid="lv-loading">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading stream settings…
        </div>
      ) : loadError ? (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
          <p className="mb-2">{loadError}</p>
          <Button size="sm" variant="outline" onClick={load}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Start your broadcast on YouTube, copy the video link, and paste it here. Sportified embeds the video; it
            doesn't start the broadcast, and the status below is set by you — it isn't detected from YouTube.
          </p>

          <div className="space-y-1.5">
            <Label htmlFor={`${idBase}-url`} className="text-xs">
              YouTube video link
            </Label>
            <Input
              id={`${idBase}-url`}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://www.youtube.com/watch?v=…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={() => setTouched(true)}
              aria-invalid={!!urlError}
              aria-describedby={urlError ? `${idBase}-url-error` : undefined}
              disabled={saving || removing}
            />
            {urlError && (
              <p id={`${idBase}-url-error`} role="alert" className="text-xs text-destructive">
                {urlError}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${idBase}-status`} className="text-xs">
                Stream status
              </Label>
              <Select
                value={status}
                onValueChange={(v) => isStreamStatus(v) && setStatus(v)}
                disabled={saving || removing}
              >
                <SelectTrigger id={`${idBase}-status`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STREAM_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {STREAM_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <label
                htmlFor={`${idBase}-enabled`}
                className="flex items-center justify-between gap-3 w-full rounded-md border border-border px-3 h-10 cursor-pointer"
              >
                <span className="text-sm">Show to viewers</span>
                <Switch
                  id={`${idBase}-enabled`}
                  checked={enabled}
                  onCheckedChange={setEnabled}
                  disabled={saving || removing}
                />
              </label>
            </div>
          </div>

          {parsed && isParseOk(parsed) && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs"
                onClick={() => setShowPreview((v) => !v)}
              >
                {showPreview ? "Hide preview" : "Preview what viewers will see"}
              </Button>
              {showPreview && (
                <YouTubeLivePlayer videoId={parsed.videoId} status={status} title={matchLabel} />
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button onClick={handleSave} disabled={saving || removing || (!!stream && !dirty)}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Saving…
                </>
              ) : stream ? (
                "Save changes"
              ) : (
                "Add live video"
              )}
            </Button>
            {stream && (
              <>
                <Button asChild variant="outline" size="sm">
                  <a href={stream.youtube_url} target="_blank" rel="noopener noreferrer">
                    Open on YouTube <ExternalLink className="h-3 w-3 ml-1" />
                  </a>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmOpen(true)}
                  disabled={saving || removing}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                </Button>
              </>
            )}
          </div>
        </>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove live video?</AlertDialogTitle>
            <AlertDialogDescription>
              This detaches the YouTube video from {matchLabel}. The match, its score and the event are not affected,
              and the video itself stays on YouTube.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleRemove();
              }}
              disabled={removing}
            >
              {removing ? "Removing…" : "Remove video"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
