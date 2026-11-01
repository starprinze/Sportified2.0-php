import DashboardShell from "./DashboardShell";
import { ADMIN_GROUPS } from "@/lib/navigation";

export default function SuperAdminLayout() {
  return <DashboardShell tagline="Platform control" roleLabel="Super Admin" groups={ADMIN_GROUPS} />;
}
