import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function Wordmark({ to = "/", className }: { to?: string; className?: string }) {
  return (
    <Link
      to={to}
      aria-label="Sportified home"
      className={cn("font-headline text-2xl tracking-[0.06em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      Sportified
    </Link>
  );
}
