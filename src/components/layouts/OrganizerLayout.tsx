import DashboardShell from "./DashboardShell";
import { useAuth } from "@/hooks/useAuth";
import { ORGANIZER_GROUPS } from "@/lib/navigation";

export default function OrganizerLayout() {
  const { orgRole } = useAuth();
  const roleLabel = orgRole === "staff" ? "Staff" : "Organizer";
  return <DashboardShell tagline="Tournament manager" roleLabel={roleLabel} groups={ORGANIZER_GROUPS} />;
}
