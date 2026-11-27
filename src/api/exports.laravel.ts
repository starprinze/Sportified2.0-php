import { http } from "./http/client";
import { orgFor } from "./events.laravel";
import type { ExportedFile, ExportFormat } from "./exports.types";

/** Server-built CSV/PDF of an event's fixtures and standings. The server checks permission and tenancy. */
export async function exportEventFile(eventId: string, format: ExportFormat): Promise<ExportedFile> {
  const org = await orgFor(eventId);
  return (await http<{ data: ExportedFile }>(`/organisations/${org}/events/${eventId}/export?format=${format}`)).data;
}
