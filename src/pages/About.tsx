import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Bell, Camera, Medal, Network, Radio, Target, Users, Building2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FeatureBand } from "@/components/system";
import { useAuth } from "@/hooks/useAuth";

const AUDIENCES = ["Schools", "Universities", "Clubs", "Communities", "Associations", "Organisations", "Professional organisers"];

const PILLARS = [
  { icon: Network, title: "Run tournaments", body: "Create events, register teams, generate or manage fixtures and brackets, and control matches from one dashboard." },
  { icon: Radio, title: "Follow live", body: "Real-time scores, match centres and optional live video, on any device, for any sport." },
  { icon: Target, title: "Predict and compete", body: "Call the score, earn points and climb the leaderboard. Predictions are for bragging rights, not betting." },
];

const FEATURES = [
  { icon: Network, label: "Fixtures and brackets" },
  { icon: Zap, label: "Real-time scores" },
  { icon: Medal, label: "Standings and rankings" },
  { icon: Target, label: "Predictions and leaderboards" },
  { icon: Users, label: "Team and player management" },
  { icon: Camera, label: "Tournament galleries" },
  { icon: Bell, label: "Notifications" },
  { icon: BarChart3, label: "Analytics and reports" },
  { icon: Building2, label: "Multi-organisation management" },
];

export default function About() {
  const { user, canManage } = useAuth();
  const createHref = user && canManage ? "/organizer" : "/login?mode=signup&redirect=%2Forganizer";
  return (
    <div>
      <FeatureBand className="border-b border-border">
        <div className="container py-14 sm:py-20">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">About Sportified</p>
          <h1 className="font-headline text-6xl sm:text-8xl">
            Every sport.
            <br />
            <span className="text-primary">One platform.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Sportified is a multi-sport tournament management and engagement platform for schools, universities, clubs,
            communities, associations and professional organisers.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="cut focus-visible:ring-inset focus-visible:ring-offset-0">
              <Link to="/events">
                Explore tournaments <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to={createHref}>Create a tournament</Link>
            </Button>
          </div>
        </div>
      </FeatureBand>

      <section className="container py-12 sm:py-16">
        <h2 className="font-headline mb-8 text-3xl sm:text-4xl">What it does</h2>
        <div className="grid gap-px border border-border bg-border md:grid-cols-3">
          {PILLARS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="bg-card p-6">
              <Icon className="mb-4 h-6 w-6 text-primary" aria-hidden />
              <h3 className="font-headline mb-2 text-2xl">{title}</h3>
              <p className="text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-muted/30">
        <div className="container py-12 sm:py-16">
          <h2 className="font-headline mb-6 text-3xl sm:text-4xl">Built for competition of every kind</h2>
          <ul className="flex flex-wrap gap-2.5">
            {AUDIENCES.map((a) => (
              <li key={a} className="border border-border bg-card px-4 py-2 text-sm font-medium">{a}</li>
            ))}
          </ul>
          <p className="mt-5 max-w-2xl text-sm text-muted-foreground">
            Football, basketball, volleyball, handball, tennis, table tennis, badminton, athletics, chess, esports and
            more. Scoring and standings adapt to the sport being played.
          </p>
        </div>
      </section>

      <section className="container py-12 sm:py-16">
        <h2 className="font-headline mb-6 text-3xl sm:text-4xl">Everything in one place</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3 border border-border bg-card p-4">
              <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span className="text-sm font-medium">{label}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
