import { useRef } from "react";
import { cn } from "@/lib/utils";

interface Option<T extends string> { value: T; label: string }

/** Accessible radio-group segmented control (arrow keys move and select). */
export function SegmentedControl<T extends string>({
  value, onChange, options, label, className, dense,
}: { value: T; onChange: (v: T) => void; options: Option<T>[]; label: string; className?: string; dense?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (from: number, delta: number) => {
    const next = (from + delta + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex border border-border", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => (refs.current[i] = el)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(i, 1); }
              if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(i, -1); }
            }}
            className={cn(
              dense ? "flex-1 px-2.5 py-1.5 text-xs font-bold" : "flex-1 px-3 py-2.5 text-sm font-bold",
              " transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
