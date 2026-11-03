import { FeatureBand, ThemeSelector } from "@/components/system";
import { Wordmark } from "@/components/nav/Wordmark";

/**
 * Shared frame for sign-in, forgot-password and reset-password.
 * Large screens get a dark brand panel; every size gets the theme selector.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <FeatureBand className="hidden flex-col justify-between p-12 lg:flex">
        <Wordmark className="text-3xl" />
        <div>
          <h2 className="font-headline text-6xl leading-[0.95]">Every sport.<br />One platform.</h2>
          <p className="mt-4 max-w-sm text-muted-foreground">
            Run tournaments, follow live scores and predict results, with fixtures, brackets and standings in one place.
          </p>
        </div>
        <span aria-hidden />
      </FeatureBand>
      <div className="flex min-w-0 flex-col">
        <div className="flex items-center justify-between gap-3 p-4">
          <span className="lg:invisible"><Wordmark /></span>
          <ThemeSelector dense className="w-44" />
        </div>
        <main id="main" className="flex flex-1 items-center justify-center p-4 pb-12">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
