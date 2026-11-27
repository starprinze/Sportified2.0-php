import { backendFor } from "./backend";
import * as laravel from "./media.laravel";
import * as supabaseMedia from "./media.supabase";
import type { GalleryUpload } from "./media.types";

// Event galleries. Implementation per module: VITE_API_BACKEND_MEDIA=laravel (default supabase).
// On Laravel, files live in Cloudinary: the browser uploads with a server-made signature and the server records the result.

export type { GalleryUpload } from "./media.types";

const impl = () => (backendFor("media") === "laravel" ? laravel : supabaseMedia);

export const countEventMedia = (eventId: string): Promise<number> => impl().countEventMedia(eventId);
export const galleryThumbnailUrl = (path: string | null, fallback: string): string => impl().galleryThumbnailUrl(path, fallback);
export const listEventGallery = <T = Record<string, unknown>>(eventId: string, limit = 200): Promise<T[]> => impl().listEventGallery<T>(eventId, limit);
export const uploadGalleryItem = (u: GalleryUpload): Promise<void> => impl().uploadGalleryItem(u);
export const removeGalleryItem = (item: { id: string; url: string | null; thumbnail_url: string | null }): Promise<void> => impl().removeGalleryItem(item);
