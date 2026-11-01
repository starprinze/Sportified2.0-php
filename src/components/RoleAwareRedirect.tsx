import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

/**
 * Legacy `/admin/*` paths that exist in both experiences. A Super Admin lands in
 * the platform-wide area; everyone else lands in the organizer area (whose guard
 * handles sign-in and permissions exactly as before). Query string and hash are kept.
 */
export function RoleAwareRedirect({ superAdminTo, organizerTo }: { superAdminTo: string; organizerTo: string }) {
  const { isSuperAdmin, loading } = useAuth();
  const { search, hash } = useLocation();
  if (loading) return <div role="status" aria-busy="true" className="p-8 text-center text-sm text-muted-foreground">Loading…</div>;
  return <Navigate to={`${isSuperAdmin ? superAdminTo : organizerTo}${search}${hash}`} replace />;
}
