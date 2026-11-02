import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

/**
 * Super Admin user and role management. The server performs every action and decides whether
 * the caller is allowed; actions are "list", "audit", and the role/ban/delete operations the
 * page sends. Phase 2 replaces this with dedicated Laravel endpoints.
 */
export async function callAdminUsers<T = Record<string, unknown>>(payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("admin-users", { body: payload });
  if (error) throw toApiError(error);
  const failure = (data as { error?: string } | null)?.error;
  if (failure) throw toApiError(new Error(failure));
  return data as T;
}
