import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ExternalLink, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ThemeSelector } from "@/components/system";
import { AppDrawer } from "@/components/nav/AppDrawer";
import { navLinkClass } from "@/components/nav/navStyles";
import { Wordmark } from "@/components/nav/Wordmark";
import type { NavGroup, NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Kept so existing imports of the item type keep working. */
export type DashboardNavItem = NavItem;

interface DashboardShellProps {
  /** Descriptor under the wordmark (e.g. "Platform control"). */
  tagline: string;
  /** Role label shown as a badge. */
  roleLabel: string;
  groups: NavGroup[];
}

/**
 * Shared shell for the Organizer and Super Admin experiences.
 *  - under 640px: top bar with the menu button; the slide-out drawer is the only navigation
 *  - 640-1023px: 72px icon rail
 *  - 1024px and up: 240px grouped rail
 * Theme switching is in the top bar (640px and up) and in the drawer (mobile).
 */
export default function DashboardShell({ tagline, roleLabel, groups }: DashboardShellProps) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const home = groups[0]?.items[0]?.to ?? "/";
  const items = groups.flatMap((g) => g.items);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Tablet: icon rail */}
      <aside aria-label="Sidebar" className="sticky top-0 hidden h-screen w-[72px] shrink-0 flex-col items-center border-r border-border bg-card sm:flex lg:hidden">
        <Link to={home} aria-label="Sportified dashboard home" className="font-headline grid h-16 w-full place-items-center border-b border-border text-2xl">
          S
        </Link>
        <nav aria-label="Dashboard" className="flex w-full flex-1 flex-col overflow-y-auto py-2">
          {items.map(({ to, label, icon: Icon, end }) => (
            <Tooltip key={to}>
              <TooltipTrigger asChild>
                <NavLink
                  to={to}
                  end={end}
                  aria-label={label}
                  className={({ isActive }) =>
                    cn(
                      "grid h-12 w-full place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      isActive
                        ? "bg-background text-foreground shadow-[inset_3px_0_0_hsl(var(--primary-glow))]"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )
                  }
                >
                  <Icon className="h-5 w-5" aria-hidden />
                </NavLink>
              </TooltipTrigger>
              <TooltipContent side="right">{label}</TooltipContent>
            </Tooltip>
          ))}
        </nav>
        <div className="flex w-full flex-col border-t border-border py-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Link to="/" aria-label="View public site" className="grid h-12 w-full place-items-center text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <ExternalLink className="h-5 w-5" aria-hidden />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">View public site</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" onClick={handleSignOut} aria-label="Sign out" className="grid h-12 w-full place-items-center text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <LogOut className="h-5 w-5" aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Sign out</TooltipContent>
          </Tooltip>
        </div>
      </aside>

      {/* Desktop: full rail */}
      <aside aria-label="Sidebar" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="shrink-0 border-b border-border px-4 py-3">
          <Wordmark to={home} />
          <div className="text-xs text-muted-foreground">{tagline}</div>
        </div>
        <nav aria-label="Dashboard" className="flex-1 overflow-y-auto py-2">
          {groups.map((g, i) => (
            <div key={g.heading ?? i} className="pb-2">
              {g.heading && <p className="px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">{g.heading}</p>}
              {g.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={navLinkClass}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="shrink-0 space-y-1 border-t border-border p-3">
          <Button asChild variant="ghost" size="sm" className="w-full justify-start gap-3 text-muted-foreground">
            <Link to="/"><ExternalLink className="h-4 w-4" aria-hidden /> View public site</Link>
          </Button>
          <Button variant="ghost" size="sm" className="w-full justify-start gap-3 text-muted-foreground" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-2 backdrop-blur sm:h-16 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="sm:hidden"><AppDrawer context="dashboard" groups={groups} /></span>
            <Badge variant="secondary" className="font-medium">{roleLabel}</Badge>
            {user?.email && <span className="hidden truncate text-sm text-muted-foreground sm:inline">{user.email}</span>}
          </div>
          <ThemeSelector dense className="hidden w-44 sm:flex" />
        </header>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 p-4 focus:outline-none sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
