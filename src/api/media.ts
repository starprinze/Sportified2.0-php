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
