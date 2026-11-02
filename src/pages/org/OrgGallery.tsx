import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listScopedEvents } from "@/api/events";
import { countMediaByEvent } from "@/api/analytics";
import { useAuth } from "@/hooks/useAuth";
import { Image as ImageIcon, ArrowRight } from "lucide-react";
import { EmptyState, LoadingState, PageHeader, StatusChip } from "@/components/system";

interface EventMedia {
  id: string;
  name: string;
  photos: number;
}

export default function OrgGallery() {
  const { managedOrgId, isSuperAdmin } = useAuth();
  const [events, setEvents] = useState<EventMedia[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const list = await listScopedEvents<{ id: string; name: string }>({
        organizationId: !isSuperAdmin ? managedOrgId : null,
      }).catch(() => []);
      const counts = await countMediaByEvent(list.map((e) => e.id)).catch(() => ({} as Record<string, number>));
      setEvents(list.map((e) => ({ id: e.id, name: e.name, photos: counts[e.id] ?? 0 })));
      setLoading(false);
    };
    void load();
  }, [managedOrgId, isSuperAdmin]);

  if (loading) return <LoadingState rows={2} label="Loading gallery" />;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Gallery" description="Media for each of your events. Open an event to upload and manage photos." />

      {events.length === 0 ? (
        <EmptyState icon={<ImageIcon className="h-8 w-8" aria-hidden />} title="No events yet" description="Create an event first, then add photos to it." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {events.map((e) => (
            <li key={e.id}>
              <Link
                to={`/events/${e.id}`}
                className="group flex items-center gap-3 border border-border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ImageIcon className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.name}</span>
                  <StatusChip className="mt-1"><span className="font-score">{e.photos}</span> media</StatusChip>
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
