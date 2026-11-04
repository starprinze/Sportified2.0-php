import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, Medal, Radio, Sparkles, Swords, Target, Trophy, Users } from "lucide-react";
import { fetchOrganizerOverview, type OrganizerOverview } from "@/api/dashboards";
import { useAuth } from "@/hooks/useAuth";
import CreateOrganization from "@/components/CreateOrganization";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState, PageHeader, ScorePlate, StatusChip } from "@/components/system";
import { ActivityList } from "@/components/dashboard/ActivityList";
import { LiveBoard } from "@/components/dashboard/LiveBoard";
import { QuickLinks, type QuickLink } from "@/components/dashboard/QuickLinks";
import { StatTile } from "@/components/dashboard/StatTile";

const QUICK_LINKS: QuickLink[] = [
  { to: "/organizer/events", label: "Create an event", description: "Set up a new tournament", icon: CalendarPlus },
  { to: "/organizer/teams", label: "Add teams", description: "Register the teams taking part", icon: Users },
  { to: "/organizer/matches", label: "Generate fixtures", description: "Build the bracket or schedule", icon: Sparkles },
  { to: "/organizer/live", label: "Start a match", description: "Go live and record scores", icon: Swords },
];

const roleLabel = (r: string | null) => (r === "owner" ? "Owner" : r === "staff" ? "Staff" : "Organizer");
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Time to be set");

export default function OrgDashboard() {
  const { user, managedOrgId, isSuperAdmin, orgRole, loading } = useAuth();
  const [overview, setOverview] = useState<OrganizerOverview | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!managedOrgId) {
      setBusy(false);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      setOverview(await fetchOrganizerOverview(managedOrgId));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [managedOrgId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading || busy) {
    return (
      <div className="max-w-6xl">
        <PageHeader title="Dashboard" />
        <LoadingState rows={4} label="Loading your dashboard" />
      </div>
    );
  }

  if (!user) {
    return (
      <EmptyState
        className="mx-auto max-w-xl"
        title="Sign in to continue"
        description="Sign in to run your organization's tournaments."
        action={undefined}
        icon={<Trophy className="h-8 w-8" aria-hidden />}
      />
    );
  }

  // First-run onboarding: no organization yet (and not a global super admin).
  if (!managedOrgId && !isSuperAdmin) return <CreateOrganization onCreated={load} />;

  if (!managedOrgId && isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl py-12 text-center">
        <h1 className="font-headline text-4xl">Super Admin</h1>
        <p className="mt-2 text-muted-foreground">You govern the whole platform. Open platform control to continue.</p>
        <Button asChild className="mt-6"><Link to="/super-admin">Open platform control</Link></Button>
      </div>
    );
  }

  if (failed || !overview) {
    return (
      <div className="max-w-6xl">
        <PageHeader title="Dashboard" />
        <ErrorState title="Could not load your dashboard" description="Check your connection and try again." onRetry={load} />
      </div>
    );
  }

  const { org, counts, activity, liveMatches, upcomingMatches } = overview;

  return (
    <div className="max-w-6xl">
      <PageHeader
        kicker={roleLabel(orgRole)}
        title={org?.name ?? "Your organization"}
        description={org?.description || "Run your tournaments from one place."}
        actions={<Button asChild><Link to="/organizer/events">Create event</Link></Button>}
      />

      <LiveBoard matches={liveMatches} count={counts.live} controlHref="/organizer/live" />

      <section aria-label="Overview" className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Active events" value={counts.events} icon={Trophy} to="/organizer/events" />
        <StatTile label="Registered teams" value={counts.teams} icon={Users} to="/organizer/teams" />
        <StatTile label="Live matches" value={counts.live} icon={Radio} to="/organizer/live" />
        <StatTile label="Predictions today" value={counts.predictionsToday} icon={Target} to="/organizer/predictions" />
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-8">
          <section aria-labelledby="up-next">
            <h2 id="up-next" className="font-headline mb-3 text-2xl sm:text-3xl">Up next</h2>
            {upcomingMatches.length === 0 ? (
              <EmptyState
                icon={<Swords className="h-8 w-8" aria-hidden />}
                title="No scheduled matches"
                description="Give fixtures a date and time and the next ones show here."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {upcomingMatches.map((m) => (
                  <ScorePlate
                    key={m.id}
                    upcoming
                    teamA={m.teamA}
                    teamB={m.teamB}
                    scoreA={null}
                    scoreB={null}
                    meta={[m.eventName, `Round ${m.round}`].filter(Boolean).join(" · ")}
                    footer={<StatusChip>{when(m.scheduledAt)}</StatusChip>}
                  />
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="shortcuts">
            <h2 id="shortcuts" className="font-headline mb-3 text-2xl sm:text-3xl">Shortcuts</h2>
            <QuickLinks links={QUICK_LINKS} />
          </section>
        </div>

        <section aria-labelledby="recent">
          <h2 id="recent" className="font-headline mb-3 text-2xl sm:text-3xl">Recent activity</h2>
          <ActivityList items={activity} />
          <Button asChild variant="ghost" size="sm" className="mt-2 gap-2 text-muted-foreground">
            <Link to="/organizer/leaderboard"><Medal className="h-4 w-4" aria-hidden /> View leaderboard</Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
