import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

const PHOTO_BUCKET = "event-photos";

/** Number of photos/videos in an event's gallery. */
export async function countEventMedia(eventId: string): Promise<number> {
  const { count, error } = await supabase
    .from("event_photos").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  if (error) throw toApiError(error);
  return count ?? 0;
}

/** Square thumbnail URL for a stored gallery file; falls back when there is no stored path. */
export function galleryThumbnailUrl(path: string | null, fallback: string): string {
  if (!path) return fallback;
  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path, {
    transform: { width: 400, height: 400, resize: "cover" },
  });
  return data.publicUrl ?? fallback;
}

const GALLERY_COLUMNS = "id,event_id,url,thumbnail_url,caption,width,height,cloudinary_public_id,created_at,media_type";

export async function listEventGallery<T = Record<string, unknown>>(eventId: string, limit = 200): Promise<T[]> {
  const { data, error } = await supabase
    .from("event_photos").select(GALLERY_COLUMNS).eq("event_id", eventId)
    .order("created_at", { ascending: false }).limit(limit);
  if (error) throw toApiError(error);
  return (data as T[] | null) ?? [];
}

export interface GalleryUpload {
  eventId: string;
  file: Blob;
  contentType: string;
  extension: string;
  isVideo: boolean;
  width: number | null;
  height: number | null;
}

/** Stores the file, then records it in the event gallery. Throws if either step fails. */
export async function uploadGalleryItem(u: GalleryUpload): Promise<void> {
  const path = `${u.eventId}/${crypto.randomUUID()}.${u.extension}`;
  const { error: upErr } = await supabase.storage.from(PHOTO_BUCKET).upload(path, u.file, { contentType: u.contentType, upsert: false });
  if (upErr) throw toApiError(upErr, "Upload failed");
  const { error: insErr } = await supabase.from("event_photos").insert({
    event_id: u.eventId,
    url: supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl,
    thumbnail_url: u.isVideo ? null : path,
    width: u.width,
    height: u.height,
    cloudinary_public_id: null,
    media_type: u.isVideo ? "video" : "image",
  } as never);
  if (insErr) throw toApiError(insErr);
}

/** Deletes the stored file (best effort, only if it lives in our bucket) and then the gallery record. */
export async function removeGalleryItem(item: { id: string; url: string | null; thumbnail_url: string | null }): Promise<void> {
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`;
  if (item.thumbnail_url && !item.thumbnail_url.startsWith("http")) {
    await supabase.storage.from(PHOTO_BUCKET).remove([item.thumbnail_url]);
  } else if (item.url?.includes(marker)) {
    const path = item.url.split(marker)[1];
    if (path) await supabase.storage.from(PHOTO_BUCKET).remove([path]);
  }
  const { error } = await supabase.from("event_photos").delete().eq("id", item.id);
  if (error) throw toApiError(error);
}
