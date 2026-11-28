import * as laravel from "./adminUsers.laravel";

/**
 * Super Admin user and role management. The server performs every action and decides whether the caller is allowed.
 * "impersonate" is not offered by Laravel.
 */
export async function callAdminUsers<T = Record<string, unknown>>(payload: Record<string, unknown>): Promise<T> {
  return laravel.callAdminUsers<T>(payload);
}
