import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="container flex min-h-[60vh] flex-col items-start justify-center py-16">
      <p className="font-score text-sm font-bold uppercase tracking-[0.12em] text-muted-foreground">Error 404</p>
      <h1 className="font-headline mt-2 text-6xl sm:text-8xl">Page not found</h1>
      <p className="mt-4 max-w-md text-muted-foreground">That page doesn't exist or has moved. Head back to the action.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild className="cut focus-visible:ring-inset focus-visible:ring-offset-0">
          <Link to="/">Back to home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/events">Browse tournaments</Link>
        </Button>
      </div>
    </div>
  );
};

export default NotFound;
