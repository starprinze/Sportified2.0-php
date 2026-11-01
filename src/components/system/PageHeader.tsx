import { cn } from "@/lib/utils";

/** Standard page title block: optional kicker, display headline, description, actions. */
export function PageHeader({ kicker, title, description, actions, className }: {
  kicker?: string; title: string; description?: string; actions?: React.ReactNode; className?: string;
}) {
  return (
    <header className={cn("mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8", className)}>
      <div className="min-w-0">
        {kicker && <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">{kicker}</p>}
        <h1 className="font-headline break-words text-4xl sm:text-5xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
