import { cn } from "@/lib/utils";

/** "LIVE" marker. Use only on genuinely live data. */
export function LiveBadge({ className, label = "Live" }: { className?: string; label?: string }) {
  return (
    <span
      data-testid="live-badge"
      className={cn("inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-live", className)}
    >
      <span aria-hidden className="live-dot h-[7px] w-[7px] rounded-full" />
      {label}
    </span>
  );
}
