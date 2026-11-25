// Supabase implementation of the settings contract (see settings.ts). Removed in Stage 12.
import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

// Public, non-secret platform settings (e.g. the Cloudinary cloud name and unsigned upload preset).
// Never store secrets here: values are readable by every visitor.

export async function getPublicSettings(keys: string[]): Promise<Record<string, string | null>> {
  const { data } = await supabase.from("app_config").select("key,value").in("key", keys);
  return Object.fromEntries(((data ?? []) as Array<{ key: string; value: string | null }>).map((r) => [r.key, r.value]));
}

/** Super Admin only (enforced by the server). */
export async function savePublicSettings(values: Record<string, string | null>): Promise<void> {
  const updated_at = new Date().toISOString();
  const { error } = await supabase
    .from("app_config")
    .upsert(Object.entries(values).map(([key, value]) => ({ key, value, updated_at })), { onConflict: "key" });
  if (error) throw toApiError(error);
}
