import { ApiError } from "./errors";
import { http, httpData } from "./http/client";
import { orgFor as orgForEvent } from "./events.laravel";
import type { GalleryUpload } from "./media.types";

// Laravel + Cloudinary gallery. The API secret never reaches the browser: the server signs one upload into this event's folder,
// the browser sends the file straight to Cloudinary, and the server verifies and records the result.

interface Item { id: string; [k: string]: unknown }
interface Ticket { cloud_name: string; api_key: string; timestamp: number; signature: string; folder: string; resource_type: "image" | "video" }
interface CloudinaryResult { public_id: string; secure_url: string; width?: number; height?: number }

const orgOfItem = new Map<string, string>();

export async function countEventMedia(eventId: string): Promise<number> {
  const counts = (await http<{ data: Record<string, number> }>("/media/counts", { query: { events: eventId } })).data;
  return counts[eventId] ?? 0;
}

/** Cloudinary thumbnails are stored as full https URLs; anything else falls back. */
export function galleryThumbnailUrl(path: string | null, fallback: string): string {
  return path && /^https:\/\//.test(path) ? path : fallback;
}

export async function listEventGallery<T = Record<string, unknown>>(eventId: string, limit = 200): Promise<T[]> {
  try {
    const org = await orgForEvent(eventId);
    const rows = (await http<{ data: Item[] }>(`/organisations/${org}/events/${eventId}/media`, { query: { limit } })).data;
    rows.forEach((r) => orgOfItem.set(r.id, org));
    return rows as unknown as T[];
  } catch (err) {
    if (!(err instanceof ApiError) || ![401, 403, 404].includes(err.status ?? 0) && err.code !== "no_organization") throw err;
  }
  return (await http<{ data: T[] }>(`/events/${eventId}/media`, { query: { limit } })).data;
}

/** Square 400px thumbnail via a Cloudinary delivery transformation. */
const thumbnailOf = (secureUrl: string) => secureUrl.replace("/upload/", "/upload/c_fill,w_400,h_400/");

export async function uploadGalleryItem(u: GalleryUpload): Promise<void> {
  const org = await orgForEvent(u.eventId);
  const kind = u.isVideo ? "video" : "image";
  const ticket = (await http<{ data: Ticket }>(`/organisations/${org}/events/${u.eventId}/media/ticket`, { method: "POST", body: { kind } })).data;

  const form = new FormData();
  form.append("file", u.file);
  form.append("api_key", ticket.api_key);
  form.append("timestamp", String(ticket.timestamp));
  form.append("signature", ticket.signature);
  form.append("folder", ticket.folder);
  let uploaded: CloudinaryResult;
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${ticket.cloud_name}/${ticket.resource_type}/upload`, { method: "POST", body: form });
    if (!res.ok) throw new ApiError("Upload failed", { status: res.status, code: "upload_failed" });
    uploaded = (await res.json()) as CloudinaryResult;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("Upload failed. Check your connection and try again.", { code: "network" });
  }

  await http(`/organisations/${org}/events/${u.eventId}/media`, {
    method: "POST",
    body: {
      kind, public_id: uploaded.public_id, url: uploaded.secure_url, thumbnail_url: u.isVideo ? null : thumbnailOf(uploaded.secure_url),
      width: uploaded.width ?? u.width, height: uploaded.height ?? u.height,
    },
  });
}

export async function removeGalleryItem(item: { id: string; url: string | null; thumbnail_url: string | null }): Promise<void> {
  const org = orgOfItem.get(item.id) ?? (await httpData<{ memberships: Array<{ organisation: { id: string } }> }>("/me/access")).memberships[0]?.organisation.id;
  if (!org) throw new ApiError("You are not a member of an organization.", { code: "no_organization" });
  await http(`/organisations/${org}/media/${item.id}`, { method: "DELETE" });
}
