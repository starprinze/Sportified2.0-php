import { useEffect, useState } from "react";
import { fetchPlatformAnalytics } from "@/api/analytics";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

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
    <div className="space-y-8 max-w-5xl">
      <header>
        <h1 className="text-2xl font-display font-bold">Analytics</h1>
        <p className="text-sm text-muted-foreground">Platform-wide engagement and tournament distribution.</p>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total predictions", value: predTotal },
          { label: "Upcoming", value: statusTally.upcoming ?? 0 },
          { label: "Ongoing", value: statusTally.ongoing ?? 0 },
          { label: "Completed", value: statusTally.completed ?? 0 },
        ].map((s) => (
          <Card key={s.label} className="p-4 shadow-card">
            <div className="text-2xl font-display font-bold">{s.value}</div>
            <div className="text-xs text-muted-foreground">{s.label}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <h2 className="font-display font-semibold mb-4">Events per organization</h2>
        {orgRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No organizations yet.</p>
        ) : (
          <ul className="space-y-3">
            {orgRows.map((o) => (
              <li key={o.id} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium truncate">{o.name}</span>
                  <span className="text-muted-foreground">{o.events}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(o.events / maxOrg) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-display font-semibold mb-4">Popular sports</h2>
        {sports.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {sports.map((s) => (
              <Badge key={s.sport} variant="secondary" className="text-sm">
                {s.sport}
                <span className="ml-1.5 text-muted-foreground">
                  {Math.round((s.count / maxSport) * 100) === 100 ? "★ " : ""}{s.count}
                </span>
              </Badge>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-display font-semibold mb-4">Notifications by type</h2>
        {Object.keys(notifTally).length === 0 ? (
          <p className="text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {Object.entries(notifTally)
              .sort((a, b) => b[1] - a[1])
              .map(([type, count]) => (
                <Badge key={type} variant="secondary" className="text-sm capitalize">
                  {type.replace(/_/g, " ")}
                  <span className="ml-1.5 text-muted-foreground">{count}</span>
                </Badge>
              ))}
          </div>
        )}
      </Card>
    </div>
  );
}
