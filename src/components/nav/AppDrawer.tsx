import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ExternalLink, LogOut, Menu, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeSelector } from "@/components/system";
import { useAuth } from "@/hooks/useAuth";
import { getDrawerGroups, getNavRole, ROLE_LABEL, type NavGroup } from "@/lib/navigation";
import { Wordmark } from "./Wordmark";
import { navLinkClass } from "./navStyles";

interface Props {
  /** "public": explore links (+ Dashboard for managers). "dashboard": full workspace nav. */
  context?: "public" | "dashboard";
  /** Overrides the role-derived groups (the dashboard shells pass their own). */
  groups?: NavGroup[];
}

/**
 * The single slide-out navigation. The menu button (top-left) is the trigger.
 * Radix handles the focus trap, Escape, overlay click and returning focus to the
 * trigger; we additionally close on any navigation.
 */
export function AppDrawer({ context = "public", groups }: Props) {
  const [open, setOpen] = useState(false);
  const { user, isSuperAdmin, canManage, orgRole, loading, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const role = getNavRole({ user, isSuperAdmin, canManage });
  const list = groups ?? getDrawerGroups(role, context);
  const redirect = encodeURIComponent(`${location.pathname}${location.search}${location.hash}`);
  const roleLabel = role === "organizer" && orgRole === "staff" ? "Staff" : ROLE_LABEL[role];

  useEffect(() => setOpen(false), [location.pathname]);

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    navigate("/");
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open menu" className="h-11 w-11">
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-[320px] max-w-[88vw] flex-col gap-0 p-0">
        <SheetHeader className="sr-only">
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription>Site navigation</SheetDescription>
        </SheetHeader>

        <div className="flex h-14 shrink-0 items-center border-b border-border px-4">
          <Wordmark />
        </div>

        <div className="shrink-0 border-b border-border p-4">
          {loading ? (
            <div className="h-11 animate-pulse bg-muted motion-reduce:animate-none" aria-hidden />
          ) : user ? (
            <div className="flex items-center gap-3">
              <div aria-hidden className="cut-sm font-score grid h-11 w-11 shrink-0 place-items-center bg-primary text-sm text-primary-foreground">
                {(user.email ?? "?").slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{user.email}</div>
                <div className="text-xs text-muted-foreground">{roleLabel}</div>
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              <Button asChild className="cut-sm focus-visible:ring-inset focus-visible:ring-offset-0">
                <Link to={`/login?mode=signup&redirect=${redirect}`}>Create account</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={`/login?redirect=${redirect}`}>Sign in</Link>
              </Button>
            </div>
          )}
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto py-2">
          {list.map((g, i) => (
            <div key={g.heading ?? i} className="pb-2">
              {g.heading && (
                <p className="px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">{g.heading}</p>
              )}
              {g.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={navLinkClass}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
          {user && (
            <div className="border-t border-border pt-2">
              <NavLink to="/profile" className={navLinkClass}>
                <UserIcon className="h-4 w-4 shrink-0" aria-hidden />
                Profile
              </NavLink>
            </div>
          )}
          {context === "dashboard" && (
            <NavLink to="/" end className={navLinkClass}>
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
              View public site
            </NavLink>
          )}
        </nav>

        <div className="shrink-0 space-y-3 border-t border-border p-4">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Theme</p>
            <ThemeSelector />
          </div>
          {user && (
            <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
