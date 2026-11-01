import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, LogOut, User as UserIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ThemeSelector } from "@/components/system";
import { AppDrawer } from "@/components/nav/AppDrawer";
import { LiveChip } from "@/components/nav/LiveChip";
import { useLiveMatchCount } from "@/hooks/useLiveMatchCount";
import { Wordmark } from "@/components/nav/Wordmark";
import { PUBLIC_ITEMS, dashboardHome, getNavRole } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Public shell. One navigation model:
 *  - under 1024px: menu button (top-left) opens the slide-out drawer
 *  - 1024px and up: the desktop top bar with links
 * There is no bottom tab bar and no floating dashboard button; managers reach
 * their dashboard from the drawer (mobile) or the top bar (desktop).
 */
export default function Layout() {
  const { user, isSuperAdmin, canManage, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const liveCount = useLiveMatchCount(); // once per layout; both top bars share it
  const role = getNavRole({ user, isSuperAdmin, canManage });
  const home = dashboardHome(role);
  const authRedirect = encodeURIComponent(`${location.pathname}${location.search}${location.hash}`);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        {/* Mobile and tablet */}
        <div className="flex h-14 items-center justify-between px-2 lg:hidden">
          <div className="flex items-center gap-1">
            <AppDrawer />
            <Wordmark />
          </div>
          <LiveChip count={liveCount} />
        </div>

        {/* Desktop */}
        <div className="container hidden h-16 items-center justify-between gap-6 lg:flex">
          <Wordmark />
          <nav aria-label="Primary" className="flex items-center gap-1">
            {PUBLIC_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "px-3 py-5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    isActive
                      ? "font-bold text-foreground shadow-[inset_0_-3px_0_hsl(var(--primary-glow))]"
                      : "font-medium text-muted-foreground hover:text-foreground",
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <LiveChip count={liveCount} />
            <ThemeSelector dense className="w-44" />
            {loading ? null : user ? (
              <>
                {home && (
                  <Button asChild size="sm" className="cut-sm gap-1.5 focus-visible:ring-inset focus-visible:ring-offset-0">
                    <Link to={home}>
                      <LayoutDashboard className="h-4 w-4" aria-hidden /> Dashboard
                    </Link>
                  </Button>
                )}
                <Button asChild size="sm" variant="ghost">
                  <Link to="/profile" className="inline-flex items-center gap-1.5">
                    <UserIcon className="h-4 w-4" aria-hidden /> Profile
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" onClick={handleSignOut} className="gap-1.5">
                  <LogOut className="h-4 w-4" aria-hidden /> Sign out
                </Button>
              </>
            ) : (
              <>
                <Button asChild size="sm" variant="ghost">
                  <Link to={`/login?redirect=${authRedirect}`}>Sign in</Link>
                </Button>
                <Button asChild size="sm" className="cut-sm focus-visible:ring-inset focus-visible:ring-offset-0">
                  <Link to={`/login?mode=signup&redirect=${authRedirect}`}>Create account</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <footer className="space-y-1 border-t border-border py-6 text-center text-xs text-muted-foreground">
        <div>Tournament management for every community · Lovable Cloud</div>
        <div>
          <Link to="/admin/login" className="transition-colors hover:text-foreground">
            Organizer login
          </Link>
        </div>
      </footer>
    </div>
  );
}
