import { ApiError } from "./errors";
import { http } from "./http/client";

// Laravel implementation of the admin-users contract: the page sends { action, ... } and expects the shapes the Supabase
// edge function returned, so each action is translated to its REST endpoint here.

interface UserDto {
  id: string; name: string | null; email: string; platform_role: string | null; disabled: boolean;
  last_login_at: string | null; created_at: string;
  memberships: Array<{ organisation: { id: string; name: string }; role: string | null }>;
}
interface AuditDto {
  id: string; action: string; actor_email: string | null; organisation: string | null; properties: Record<string, unknown> | null; occurred_at: string;
}

const toApiRole = (r: string) => (r === "org_admin" || r === "organizer" ? "organiser" : r);
const toUiRole = (r: string | null) => (r === "organiser" ? "org_admin" : (r ?? "viewer"));

export async function callAdminUsers<T = Record<string, unknown>>(payload: Record<string, unknown>): Promise<T> {
  const p = payload as Record<string, string | boolean | undefined>;
  switch (p.action) {
    case "list": {
      const [users, orgs] = await Promise.all([
        http<{ data: UserDto[] }>("/admin/users", { query: { per_page: 100 } }),
        http<{ data: Array<{ id: string; name: string }> }>("/admin/organisations", { query: { per_page: 100 } }),
      ]);
      return {
        users: users.data.map((u) => ({
          id: u.id, email: u.email, name: u.name, created_at: u.created_at, last_sign_in_at: u.last_login_at, disabled: u.disabled,
          is_admin: u.platform_role === "super_admin",
          memberships: u.memberships.map((m) => ({ organization_id: m.organisation.id, role: toUiRole(m.role), organization_name: m.organisation.name })),
        })),
        organizations: orgs.data.map((o) => ({ id: o.id, name: o.name })),
      } as T;
    }
    case "audit": {
      const res = await http<{ data: AuditDto[] }>("/admin/audit-logs", { query: { per_page: 100 } });
      return {
        entries: res.data.map((a) => ({
          id: a.id, actor_email: a.actor_email, action: a.action, target_email: null, organization_id: a.organisation,
          details: a.properties ?? {}, created_at: a.occurred_at,
        })),
      } as T;
    }
    case "setRole": {
      if (p.role === "super_admin") {
        await http(`/admin/users/${p.userId}/platform-role`, { method: "PUT", body: { platform_role: "super_admin" } });
      } else if (p.organizationId) {
        await http(`/admin/organisations/${p.organizationId}/members`, { method: "POST", body: { user: p.userId, role: toApiRole(String(p.role)) } })
          .catch(async (e) => {
            // Already a member: change the role of the existing membership instead.
            if (e instanceof ApiError && e.code === "already_member") throw new ApiError("That user is already a member; change their role from the organization's members page.", { code: e.code });
            throw e;
          });
      } else {
        await http(`/admin/users/${p.userId}/platform-role`, { method: "PUT", body: { platform_role: null } });
      }
      return {} as T;
    }
    case "assignOrg":
      await http(`/admin/organisations/${p.organizationId}/members`, { method: "POST", body: { user: p.userId, role: toApiRole(String(p.role ?? "viewer")) } });
      return {} as T;
    case "resetPassword":
      await http(`/admin/users/${p.userId}/password-reset`, { method: "POST" });
      return {} as T;
    case "setDisabled":
      await http(`/admin/users/${p.userId}/disabled`, { method: "PUT", body: { disabled: !!p.disabled } });
      return {} as T;
    case "deleteUser":
      await http(`/admin/users/${p.userId}`, { method: "DELETE" });
      return {} as T;
    default:
      throw new ApiError(`"${String(p.action)}" is not available on this backend.`, { code: "UNSUPPORTED" });
  }
}
