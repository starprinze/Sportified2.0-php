import { backendFor } from "./backend";
import * as laravel from "./adminUsers.laravel";
import * as supabaseAdmin from "./adminUsers.supabase";

/**
 * Super Admin user and role management. The server performs every action and decides whether the caller is allowed.
 * Implementation per module: VITE_API_BACKEND_ADMINUSERS=laravel (default supabase). "impersonate" is not offered by Laravel.
 */
export async function callAdminUsers<T = Record<string, unknown>>(payload: Record<string, unknown>): Promise<T> {
  return (backendFor("adminUsers") === "laravel" ? laravel : supabaseAdmin).callAdminUsers<T>(payload);
}
