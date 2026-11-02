import { useEffect, useState } from "react";
import { fetchPlatformAnalytics } from "@/api/analytics";
import { PageHeader, StatusChip } from "@/components/system";

interface OrgBreakdown {
  id: string;
  name: string;
  events: number;
}

interface SportBreakdown {
  sport: string;
  count: number;
}

export default function SuperAdminAnalytics() {
  const [orgRows, setOrgRows] = useState<OrgBreakdown[]>([]);
  const [sports, setSports] = useState<SportBreakdown[]>([]);
  const [statusTally, setStatusTally] = useState<Record<string, number>>({});
  const [predTotal, setPredTotal] = useState(0);
  const [notifTally, setNotifTally] = useState<Record<string, number>>({});

  useEffect(() => {
    const load = async () => {
      const a = await fetchPlatformAnalytics().catch(() => null);
      if (!a) return;
      const orgs = a.organizations;
      const evlist = a.events;
      const notifCount: Record<string, number> = {};
      a.notificationTypes.forEach((t) => { notifCount[t] = (notifCount[t] ?? 0) + 1; });
      setNotifTally(notifCount);

      const evByOrg: Record<string, number> = {};
      const sportTally: Record<string, number> = {};
      const status: Record<string, number> = {};
      evlist.forEach((e) => {
        if (e.organization_id) evByOrg[e.organization_id] = (evByOrg[e.organization_id] ?? 0) + 1;
        if (e.sport) sportTally[e.sport] = (sportTally[e.sport] ?? 0) + 1;
        if (e.status) status[e.status] = (status[e.status] ?? 0) + 1;
      });

      setOrgRows(
        orgs
          .map((o) => ({ id: o.id, name: o.name, events: evByOrg[o.id] ?? 0 }))
          .sort((x, y) => y.events - x.events),
      );
      setSports(
        Object.entries(sportTally)
          .map(([sport, count]) => ({ sport, count }))
          .sort((a, b) => b.count - a.count),
      );
      setStatusTally(status);
      setPredTotal(a.predictionCount);
    };
    void load();
  }, []);

  const maxOrg = Math.max(1, ...orgRows.map((o) => o.events));
  const maxSport = Math.max(1, ...sports.map((s) => s.count));

  return (
    <div className="max-w-5xl space-y-8">
      <PageHeader kicker="Super Admin" title="Analytics" description="Platform-wide engagement and tournament distribution." />

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Total predictions", value: predTotal },
          { label: "Upcoming events", value: statusTally.upcoming ?? 0 },
          { label: "Ongoing events", value: statusTally.ongoing ?? 0 },
          { label: "Completed events", value: statusTally.completed ?? 0 },
        ].map((s) => (
          <div key={s.label} className="border border-border bg-card p-4">
            <div className="text-sm text-muted-foreground">{s.label}</div>
            <div className="font-score mt-2 text-3xl">{s.value}</div>
          </div>
        ))}
      </section>

      <section aria-labelledby="by-org" className="border border-border bg-card p-5">
        <h2 id="by-org" className="font-headline mb-4 text-2xl">Events per organization</h2>
        {orgRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No organizations yet.</p>
        ) : (
          <ul className="space-y-3">
            {orgRows.map((o) => (
              <li key={o.id} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="truncate font-medium">{o.name}</span>
                  <span className="font-score text-muted-foreground">{o.events}</span>
                </div>
                <div className="h-2 overflow-hidden bg-muted" role="presentation">
                  <div className="h-full bg-primary" style={{ width: `${(o.events / maxOrg) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sports" className="border border-border bg-card p-5">
        <h2 id="sports" className="font-headline mb-4 text-2xl">Popular sports</h2>
        {sports.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {sports.map((s) => (
              <StatusChip key={s.sport} className="capitalize">
                {s.sport} <span className="font-score">{s.count}</span>
              </StatusChip>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="notif-types" className="border border-border bg-card p-5">
        <h2 id="notif-types" className="font-headline mb-4 text-2xl">Notifications by type</h2>
        {Object.keys(notifTally).length === 0 ? (
          <p className="text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {Object.entries(notifTally)
              .sort((a, b) => b[1] - a[1])
              .map(([type, count]) => (
                <StatusChip key={type} className="capitalize">
                  {type.replace(/_/g, " ")} <span className="font-score">{count}</span>
                </StatusChip>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
