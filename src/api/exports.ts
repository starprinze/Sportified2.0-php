import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

export type ExportFormat = "pdf" | "excel" | "csv" | "docx";
export interface ExportedFile { filename: string; mime: string; /** base64 */ data: string }

/** Server-built export of an event's fixtures and standings. */
export async function exportEventFile(eventId: string, format: ExportFormat): Promise<ExportedFile> {
  const { data, error } = await supabase.functions.invoke("export-event", { body: { eventId, format } });
  if (error) throw toApiError(error, "Export failed");
  return data as ExportedFile;
}

/** Offers a generated file to the browser as a download. */
export function downloadExportedFile(file: ExportedFile): void {
  const bin = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bin], { type: file.mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file.filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** AI-written recap stored on the match. Super Admin only today. */
export async function generateMatchSummary(matchId: string): Promise<{ summary?: string }> {
  const { data, error } = await supabase.functions.invoke("match-summary", { body: { matchId } });
  if (error) throw toApiError(error, "Could not generate the summary");
  return (data ?? {}) as { summary?: string };
}
