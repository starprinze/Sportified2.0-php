import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";
import type { ExportedFile, ExportFormat } from "./exports.types";

/** Server-built export of an event's fixtures and standings. */
export async function exportEventFile(eventId: string, format: ExportFormat): Promise<ExportedFile> {
  const { data, error } = await supabase.functions.invoke("export-event", { body: { eventId, format } });
  if (error) throw toApiError(error, "Export failed");
  return data as ExportedFile;
}
