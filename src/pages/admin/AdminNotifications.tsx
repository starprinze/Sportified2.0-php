import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Check, Megaphone, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { listEventOptions } from "@/api/events";
import {
  deleteAllNotifications, listRecentNotifications, markNotificationsRead, publishNotification,
} from "@/api/notifications";
import { subscribeToChanges } from "@/api/realtime";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader, SegmentedControl, StatusChip } from "@/components/system";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  event_id: string | null;
  match_id: string | null;
  team_id: string | null;
  read_at: string | null;
  created_at: string;
}

interface EventOpt { id: string; name: string }

function Composer({ onSent }: { onSent: () => void }) {
  const [type, setType] = useState("announcement");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [eventId, setEventId] = useState("none");
  const [events, setEvents] = useState<EventOpt[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listEventOptions<EventOpt>().then(setEvents).catch(() => setEvents([]));
  }, []);

  const send = async () => {
    if (!title.trim()) return toast.error("Add a title");
    setBusy(true);
    try {
      await publishNotification({
        type,
        title: title.trim(),
        body: body.trim() || null,
        eventId: eventId === "none" ? null : eventId,
      });
    } catch (err) {
      setBusy(false);
      return toast.error((err as Error).message);
    }
    setBusy(false);
    toast.success(type === "reminder" ? "Reminder sent" : "Announcement published");
    setTitle("");
    setBody("");
    onSent();
  };

  return (
    <section aria-labelledby="compose" className="mb-8 space-y-3 border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <Megaphone className="h-5 w-5 text-muted-foreground" aria-hidden />
        <h2 id="compose" className="font-headline text-2xl">Publish an announcement</h2>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="n-type">Type</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id="n-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="announcement">Announcement</SelectItem>
              <SelectItem value="reminder">Reminder</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="n-event">Link to event (optional)</Label>
          <Select value={eventId} onValueChange={setEventId}>
            <SelectTrigger id="n-event"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No event</SelectItem>
              {events.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="n-title">Title</Label>
        <Input id="n-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Finals kick off Saturday 3pm" />
      </div>
      <div>
        <Label htmlFor="n-body">Message</Label>
        <Textarea id="n-body" value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Details" />
      </div>
      <Button onClick={send} disabled={busy} className="gap-2">
        <Send className="h-4 w-4" aria-hidden /> {busy ? "Publishing…" : "Publish"}
      </Button>
    </section>
  );
}

export default function AdminNotifications() {
  const [items, setItems] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const load = useCallback(async () => {
    setItems(await listRecentNotifications<Notification>(200).catch(() => []));
  }, []);

  useEffect(() => {
    void load();
    return subscribeToChanges({ channel: "admin-notifications", table: "notifications" }, () => void load());
  }, [load]);

  const visible = filter === "unread" ? items.filter((n) => !n.read_at) : items;

  const markAllRead = async () => {
    const unread = items.filter((n) => !n.read_at);
    if (!unread.length) return;
    await markNotificationsRead(unread.map((n) => n.id)).catch(() => undefined);
    toast.success("Marked all as read");
  };

  const removeAll = async () => {
    if (!confirm("Delete all notifications?")) return;
    try {
      await deleteAllNotifications();
      toast.success("Cleared");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader title="Notifications" description="Results, new teams and the announcements you publish." />
      <Composer onSent={load} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<"all" | "unread">
          label="Filter notifications"
          value={filter}
          onChange={setFilter}
          dense
          className="w-48"
          options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread" }]}
        />
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={markAllRead} className="gap-1">
            <Check className="h-4 w-4" aria-hidden /> Mark all read
          </Button>
          <Button size="sm" variant="ghost" onClick={removeAll} className="gap-1">
            <Trash2 className="h-4 w-4 text-destructive" aria-hidden /> Clear all
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={<Bell className="h-8 w-8" aria-hidden />} title="Nothing here yet" description="New results and announcements appear here as they happen." />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card">
          {visible.map((n) => (
            <li key={n.id} className={`flex items-start gap-3 px-4 py-3 ${n.read_at ? "" : "bg-accent/40"}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold">{n.title}</h2>
                  <StatusChip>{n.type.replace(/_/g, " ")}</StatusChip>
                  {!n.read_at && <StatusChip tone="primary">New</StatusChip>}
                </div>
                {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                <time dateTime={n.created_at} className="mt-1 block text-xs text-muted-foreground">
                  {new Date(n.created_at).toLocaleString()}
                </time>
              </div>
              {n.event_id && (
                <Button asChild variant="ghost" size="sm">
                  <Link to={`/events/${n.event_id}`}>Open event</Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
