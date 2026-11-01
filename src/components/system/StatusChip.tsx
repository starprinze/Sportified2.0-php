import { cn } from "@/lib/utils";

export type ChipTone = "neutral" | "primary" | "live" | "success" | "warning";

const TONE: Record<ChipTone, string> = {
  neutral: "border-border text-muted-foreground",
  primary: "border-primary bg-primary text-primary-foreground",
  live: "border-live text-live",
  success: "border-success text-success",
  warning: "border-warning bg-warning/15 text-foreground",
};

/** Square-cornered status label (rows, cards, tables). Never cut. */
export function StatusChip({ tone = "neutral", className, children }: { tone?: ChipTone; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center border px-2 py-0.5 text-[11px] font-bold uppercase leading-4 tracking-[0.08em]",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
