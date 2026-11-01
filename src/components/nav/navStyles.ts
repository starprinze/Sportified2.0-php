import { cn } from "@/lib/utils";

/** Shared NavLink styling for the drawer and the desktop dashboard rail. */
export const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-3 px-4 min-h-11 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    isActive
      ? "bg-card font-bold text-foreground shadow-[inset_3px_0_0_hsl(var(--primary-glow))]"
      : "font-medium text-muted-foreground hover:bg-accent hover:text-foreground",
  );
