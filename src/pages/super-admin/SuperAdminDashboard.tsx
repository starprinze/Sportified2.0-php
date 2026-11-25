import { useCallback, useEffect, useState } from "react";
import { BarChart3, Building2, ClipboardCheck, HardDrive, Image as ImageIcon, Radio, Target, Trophy, Users, ShieldCheck } from "lucide-react";
import { fetchPlatformOverview, type PlatformOverview } from "@/api/dashboards";
import { ErrorState, LoadingState, PageHeader } from "@/components/system";
import { ActivityList } from "@/components/dashboard/ActivityList";
import { LiveBoard } from "@/components/dashboard/LiveBoard";
import { QuickLinks, type QuickLink } from "@/components/dashboard/QuickLinks";
import { StatTile } from "@/components/dashboard/StatTile";

// About 1.6 MB per stored media item: a friendly estimate, not exact billing.
const MB_PER_MEDIA_ITEM = 1.6;

const QUICK_LINKS: QuickLink[] = [
  { to: "/super-admin/organizations", label: "Manage organizations", description: "Every organization on the platform", icon: Building2 },
  { to: "/super-admin/applications", label: "Review applications", description: "New organizations waiting for a decision", icon: ClipboardCheck },
  { to: "/super-admin/events", label: "Manage events", description: "Review and moderate tournaments", icon: Trophy },
  { to: "/super-admin/users", label: "Manage users", description: "Accounts, roles and access", icon: Users },
  { to: "/super-admin/roles", label: "Roles and permissions", description: "Who can do what", icon: ShieldCheck },
  { to: "/super-admin/analytics", label: "View analytics", description: "Participation and engagement", icon: BarChart3 },
];

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mb-8">
      <h2 className="font-headline mb-3 text-2xl sm:text-3xl">{title}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{children}</div>
    </section>
  );
}

export default function SuperAdminDashboard() {
  const [data, setData] = useState<PlatformOverview | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData(await fetchPlatformOverview());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed || !data) {
    return (
      <div className="max-w-6xl">
        <PageHeader kicker="Super Admin" title="Platform overview" />
        {failed ? (
          <ErrorState title="Could not load platform metrics" description="Check your connection and try again." onRetry={load} />
        ) : (
          <LoadingState rows={4} label="Loading platform overview" />
        )}
      </div>
    );
  }

  const storageMb = (data.mediaItems * MB_PER_MEDIA_ITEM).toFixed(1);

  return (
    <div className="max-w-6xl">
      <PageHeader
        kicker="Super Admin"
        title="Platform overview"
        description="Every organization, event and member across Sportified."
      />

      <LiveBoard matches={data.liveNow} count={data.liveMatches} controlHref="/super-admin/live" />

      <Group title="Platform">
        <StatTile label="Organizations" value={data.organizations} icon={Building2} to="/super-admin/organizations" />
        <StatTile label="Events" value={data.events} icon={Trophy} to="/super-admin/events" />
        <StatTile label="Users" value={data.users} icon={Users} to="/super-admin/users" />
      </Group>

      <Group title="Engagement">
        <StatTile label="Live matches" value={data.liveMatches} icon={Radio} to="/super-admin/live" />
        <StatTile label="Predictions today" value={data.predictionsToday} icon={Target} to="/super-admin/analytics" />
        <StatTile label="Total predictions" value={data.totalPredictions} icon={BarChart3} to="/super-admin/analytics" />
      </Group>

      <Group title="Media">
        <StatTile label="Media items" value={data.mediaItems} icon={ImageIcon} to="/super-admin/gallery" />
        <StatTile label="Storage (estimate)" value={`${storageMb} MB`} icon={HardDrive} to="/super-admin/reports" />
      </Group>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="recent">
          <h2 id="recent" className="font-headline mb-3 text-2xl sm:text-3xl">Recent activity</h2>
          <ActivityList items={data.activity} />
        </section>
        <section aria-labelledby="shortcuts">
          <h2 id="shortcuts" className="font-headline mb-3 text-2xl sm:text-3xl">Shortcuts</h2>
          <QuickLinks links={QUICK_LINKS} />
        </section>
      </div>
    </div>
  );
}
