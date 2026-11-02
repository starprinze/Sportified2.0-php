import { useCallback, useEffect, useRef, useState } from "react";
import { galleryThumbnailUrl as thumbUrl, listEventGallery, removeGalleryItem, uploadGalleryItem } from "@/api/media";
import { subscribeToChanges } from "@/api/realtime";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState } from "@/components/system";
import { toast } from "sonner";
import { Camera, Upload, Trash2, X } from "lucide-react";
import { errMsg } from "@/lib/errors";

interface PhotoRow {
  id: string;
  event_id: string;
  url: string;
  thumbnail_url: string | null;
  caption: string | null;
  width: number | null;
  height: number | null;
  cloudinary_public_id: string | null;
  created_at: string;
  media_type?: "image" | "video" | null;
}

async function downscaleToBlob(file: File, maxDim = 2000): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    if (ratio === 1) return file;
    const w = Math.round(bitmap.width * ratio);
    const h = Math.round(bitmap.height * ratio);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85),
    );
  } catch {
    return file;
  }
}

export function EventGallery({ eventId, isAdmin }: { eventId: string; isAdmin: boolean }) {
  const [photos, setPhotos] = useState<PhotoRow[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const loadedOnce = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState<PhotoRow | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setPhotos(await listEventGallery<PhotoRow>(eventId));
      loadedOnce.current = true;
      setPhase("ready");
    } catch {
      // A failed background refresh keeps what is already on screen; only a failed first load is an error.
      if (!loadedOnce.current) setPhase("error");
    }
  }, [eventId]);

  useEffect(() => {
    setPhase("loading");
    loadedOnce.current = false;
    void load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeToChanges(
      { channel: `event-photos-${eventId}`, table: "event_photos", filter: `event_id=eq.${eventId}` },
      () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => load(), 250);
      },
    );
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [eventId]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setUploading(true);
    let ok = 0;
    let failed = 0;
    for (const file of Array.from(files)) {
      try {
        const isVideo = file.type.startsWith("video/");
        const blob = isVideo ? file : await downscaleToBlob(file, 2000);
        const ext = (file.name.split(".").pop() || (isVideo ? "mp4" : "jpg")).toLowerCase();
        // Get dimensions for nicer layout (best effort, images only)
        let width: number | null = null;
        let height: number | null = null;
        if (!isVideo) {
          try {
            const bm = await createImageBitmap(blob);
            width = bm.width;
            height = bm.height;
          } catch { /* ignore */ }
        }

        await uploadGalleryItem({
          eventId, file: blob, contentType: blob.type || file.type, extension: ext, isVideo, width, height,
        });
        ok++;
      } catch (err) {
        console.error(err);
        failed++;
      }
    }
    setUploading(false);
    if (ok) toast.success(`${ok} photo${ok === 1 ? "" : "s"} uploaded`);
    if (failed) toast.error(`${failed} upload${failed === 1 ? "" : "s"} failed`);
    if (fileInput.current) fileInput.current.value = "";
  };

  const removePhoto = async (p: PhotoRow) => {
    if (!confirm("Remove this photo?")) return;
    try {
      await removeGalleryItem(p);
      toast.success("Photo removed");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Camera className="h-4 w-4" aria-hidden />
          <span><span className="font-score">{photos.length}</span> {photos.length === 1 ? "item" : "items"}</span>
        </div>
        {isAdmin && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              aria-label="Choose photos or videos to upload"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Button onClick={() => fileInput.current?.click()} disabled={uploading} className="gap-1.5">
              <Upload className="h-4 w-4" aria-hidden /> {uploading ? "Uploading…" : "Upload media"}
            </Button>
          </>
        )}
      </div>

      {phase === "loading" ? (
        <div role="status" aria-busy="true" className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          <span className="sr-only">Loading gallery…</span>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-square animate-pulse border border-border bg-muted motion-reduce:animate-none" />
          ))}
        </div>
      ) : phase === "error" ? (
        <ErrorState
          title="Could not load the gallery"
          description="Check your connection and try again."
          onRetry={() => { setPhase("loading"); void load(); }}
        />
      ) : photos.length === 0 ? (
        <EmptyState
          icon={<Camera className="h-8 w-8" aria-hidden />}
          title="No media yet"
          description={isAdmin ? "Upload tournament photos and video highlights to share with everyone." : "Check back soon for highlights."}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {photos.map((p) => {
            const isVideo = p.media_type === "video";
            return (
              <li key={p.id} className="group relative aspect-square overflow-hidden border border-border bg-muted">
                <button
                  onClick={() => setLightbox(p)}
                  className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  aria-label={p.caption ?? (isVideo ? "Open video" : "Open photo")}
                >
                  {isVideo ? (
                    <>
                      <video src={p.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      <span className="absolute inset-0 grid place-items-center bg-black/20">
                        <span className="grid h-10 w-10 place-items-center bg-background/80 backdrop-blur">
                          <span className="ml-0.5 border-y-[6px] border-l-[10px] border-y-transparent border-l-foreground" />
                        </span>
                      </span>
                    </>
                  ) : (
                    <img
                      src={thumbUrl(p.thumbnail_url, p.url)}
                      alt={p.caption ?? "Event photo"}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  )}
                </button>
                {isAdmin && (
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute right-1.5 top-1.5 h-8 w-8 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={() => removePhoto(p)}
                    aria-label="Delete this item"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-5xl overflow-hidden border-0 bg-background p-0">
          <DialogTitle className="sr-only">{lightbox?.caption ?? "Media viewer"}</DialogTitle>
          {lightbox && (
            <div className="relative">
              {lightbox.media_type === "video" ? (
                <video src={lightbox.url} controls autoPlay playsInline className="h-auto max-h-[85vh] w-full bg-black" />
              ) : (
                <img src={lightbox.url} alt={lightbox.caption ?? "Event photo"} className="h-auto max-h-[85vh] w-full bg-black object-contain" />
              )}
              <button
                onClick={() => setLightbox(null)}
                className="absolute right-3 top-3 grid h-9 w-9 place-items-center bg-background/80 backdrop-blur hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Close"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
              {lightbox.caption && (
                <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">{lightbox.caption}</div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
