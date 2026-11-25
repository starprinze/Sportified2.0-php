import { http, httpData } from "./http/client";

export async function getPublicSettings(keys: string[]): Promise<Record<string, string | null>> {
  return httpData<Record<string, string | null>>("/settings/public", { query: { keys } });
}

/** Super Admin only (enforced by the server). Values are public: never store secrets here. */
export async function savePublicSettings(values: Record<string, string | null>): Promise<void> {
  await http("/admin/settings", { method: "PUT", body: { values } });
}
