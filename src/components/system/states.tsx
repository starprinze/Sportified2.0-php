import { AlertTriangle, CheckCircle2, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const box = "flex flex-col items-center justify-center gap-3 border border-dashed border-border p-8 text-center";

export function EmptyState({ title, description, action, icon, className }: {
  title: string; description?: string; action?: { label: string; onClick: () => void }; icon?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn(box, className)}>
      <span className="text-muted-foreground">{icon ?? <Inbox className="h-8 w-8" aria-hidden />}</span>
      <h3 className="font-headline text-2xl">{title}</h3>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <Button variant="outline" onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}

/** Plain-language error with an optional retry. Never pass raw database errors. */
export function ErrorState({ title = "Something went wrong", description, onRetry, className }: {
  title?: string; description?: string; onRetry?: () => void; className?: string;
}) {
  return (
    <div role="alert" className={cn(box, "border-destructive/40", className)}>
      <AlertTriangle className="h-8 w-8 text-destructive" aria-hidden />
      <h3 className="font-headline text-2xl">{title}</h3>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {onRetry && <Button variant="outline" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function LoadingState({ rows = 3, label = "Loading", className }: { rows?: number; label?: string; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={cn("space-y-3", className)}>
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse motion-reduce:animate-none border border-border bg-muted" />
      ))}
    </div>
  );
}

export function SuccessState({ title, description, action, className }: {
  title: string; description?: string; action?: { label: string; onClick: () => void }; className?: string;
}) {
  return (
    <div role="status" className={cn(box, "border-success/40", className)}>
      <CheckCircle2 className="h-8 w-8 text-success" aria-hidden />
      <h3 className="font-headline text-2xl">{title}</h3>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <Button onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}
