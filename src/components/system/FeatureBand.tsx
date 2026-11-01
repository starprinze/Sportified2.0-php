import { cn } from "@/lib/utils";

/**
 * Dark feature band with the titanium rule. It always uses the dark tokens (even in
 * light theme), which gives the light theme its strong dark/light contrast.
 */
export function FeatureBand({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("dark rule-titanium bg-card text-foreground", className)}>{children}</section>;
}
