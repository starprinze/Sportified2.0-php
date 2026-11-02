import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Trophy, Plus, Pencil, Trash2, Archive, ArchiveRestore } from "lucide-react";
import { createEvent, deleteEvent, listManagedEvents, setEventStatus, updateEvent } from "@/api/events";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { listSportProfiles } from "@/lib/sports";
import { toast } from "sonner";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusChip } from "@/components/system";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type FixtureFormat =
  | "single_elim"
  | "double_elim"
  | "round_robin"
  | "league"
  | "group_knockout"
  | "swiss"
  | "custom";

interface Event {
  id: string;
  name: string;
  sport: string;
  start_date: string;
  end_date: string;
  status: "upcoming" | "ongoing" | "completed" | "archived";
  format: FixtureFormat;
}

const FORMAT_LABELS: Record<FixtureFormat, string> = {
  single_elim: "Single elimination",
  double_elim: "Double elimination",
  round_robin: "Round robin",
  league: "League (home & away)",
  group_knockout: "Group stage + knockout",
  swiss: "Swiss system",
  custom: "Custom tournament",
};

export function AdminLayout() {
  const { isSuperAdmin } = useAuth();
  return (
    <div className="container py-8">
      <div className="flex items-center gap-2 mb-6 border-b border-border pb-3 overflow-x-auto">
        <AdminTab to="/admin" label="Events" />
        <AdminTab to="/admin/teams" label="Teams" />
        <AdminTab to="/admin/fixtures" label="Fixtures & Scores" />
        {isSuperAdmin && <AdminTab to="/admin/organizations" label="Organizations" />}
        {isSuperAdmin && <AdminTab to="/admin/users" label="Users" />}
        <AdminTab to="/admin/notifications" label="Notifications" />
        {isSuperAdmin && <AdminTab to="/admin/settings" label="Settings" />}
      </div>
      <Outlet />
    </div>
  );
}

function AdminTab({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      end
      to={to}
      className={({ isActive }) =>
        `px-3 py-2 text-sm font-medium rounded-md whitespace-nowrap ${
          isActive ? "bg-primary text-primary-foreground shadow-court" : "text-muted-foreground hover:text-foreground"
        }`
      }
    >
      {label}
    </NavLink>
  );
}

const emptyEvent: { name: string; sport: string; start_date: string; end_date: string; status: Event["status"]; format: FixtureFormat } = { name: "", sport: "", start_date: "", end_date: "", status: "upcoming", format: "single_elim" };

export default function AdminEvents() {
  const { isSuperAdmin, managedOrgId } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Event | null>(null);
  const [form, setForm] = useState(emptyEvent);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    // Organizers only see events that belong to their organization.
    if (!isSuperAdmin && !managedOrgId) {
      setEvents([]);
      setPhase("ready");
      return;
    }
    try {
      setEvents(await listManagedEvents<Event>(!isSuperAdmin ? managedOrgId : null));
      setPhase("ready");
    } catch {
      setPhase("error");
    }
  }, [isSuperAdmin, managedOrgId]);

  useEffect(() => {
    setPhase("loading");
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await updateEvent(editing.id, form);
        toast.success("Event updated");
      } else {
        // Stamp the event with the organizer's organization so it stays isolated.
        await createEvent(form, managedOrgId);
        toast.success("Event created");
      }
      setOpen(false);
      setEditing(null);
      setForm(emptyEvent);
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteEvent(id);
      toast.success("Event permanently deleted");
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleArchive = async (ev: Event) => {
    const next = ev.status === "archived" ? "completed" : "archived";
    try {
      await setEventStatus(ev.id, next);
      toast.success(next === "archived" ? "Event archived" : "Event restored");
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyEvent);
    setOpen(true);
  };

  const openEdit = (ev: Event) => {
    setEditing(ev);
    setForm({
      name: ev.name,
      sport: ev.sport,
      start_date: ev.start_date,
      end_date: ev.end_date,
      status: ev.status,
      format: ev.format ?? "single_elim",
    });
    setOpen(true);
  };

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Events"
        description={isSuperAdmin ? "Every tournament on the platform." : "Your organization's tournaments."}
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreate} className="gap-1.5">
                <Plus className="h-4 w-4" aria-hidden /> New event
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing ? "Edit event" : "Create event"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <Label htmlFor="ev-name">Name</Label>
                  <Input id="ev-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="ev-sport">Sport</Label>
                  <Select value={form.sport} onValueChange={(v) => setForm({ ...form, sport: v })}>
                    <SelectTrigger id="ev-sport"><SelectValue placeholder="Select a sport" /></SelectTrigger>
                    <SelectContent>
                      {listSportProfiles().map((p) => (
                        <SelectItem key={p.id} value={p.name}>
                          {p.icon} {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="ev-start">Start date</Label>
                    <Input id="ev-start" type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
                  </div>
                  <div>
                    <Label htmlFor="ev-end">End date</Label>
                    <Input id="ev-end" type="date" required value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                  </div>
                </div>
                <div>
                  <Label htmlFor="ev-status">Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Event["status"] })}>
                    <SelectTrigger id="ev-status"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="upcoming">Upcoming</SelectItem>
                      <SelectItem value="ongoing">Ongoing</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="ev-format">Tournament format</Label>
                  <Select value={form.format} onValueChange={(v) => setForm({ ...form, format: v as FixtureFormat })}>
                    <SelectTrigger id="ev-format"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(FORMAT_LABELS) as FixtureFormat[]).map((k) => (
                        <SelectItem key={k} value={k}>{FORMAT_LABELS[k]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create event"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {phase === "loading" ? (
        <LoadingState rows={3} label="Loading events" />
      ) : phase === "error" ? (
        <ErrorState title="Could not load events" description="Check your connection and try again." onRetry={() => { setPhase("loading"); void load(); }} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-8 w-8" aria-hidden />}
          title="No events yet"
          description="Create your first tournament to start adding teams and fixtures."
          action={{ label: "New event", onClick: openCreate }}
        />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card">
          {events.map((ev) => (
            <li key={ev.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-bold">{ev.name}</h2>
                  <StatusChip className="capitalize">{ev.status}</StatusChip>
                  <StatusChip>{FORMAT_LABELS[ev.format ?? "single_elim"]}</StatusChip>
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">
                  {ev.sport} · {new Date(ev.start_date).toLocaleDateString()} to {new Date(ev.end_date).toLocaleDateString()}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button asChild variant="ghost" size="sm"><Link to={`/events/${ev.id}`}>View</Link></Button>
                <Button variant="ghost" size="icon" onClick={() => openEdit(ev)} aria-label={`Edit ${ev.name}`} title="Edit">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleArchive(ev)}
                  aria-label={`${ev.status === "archived" ? "Restore" : "Archive"} ${ev.name}`}
                  title={ev.status === "archived" ? "Restore event" : "Archive event"}
                >
                  {ev.status === "archived" ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                </Button>
                {isSuperAdmin && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${ev.name} permanently`} title="Delete permanently">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete “{ev.name}” permanently?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                          <div className="space-y-2 text-left">
                            <p>Deleting this event will remove:</p>
                            <ul className="list-disc space-y-0.5 pl-5">
                              <li>matches</li>
                              <li>predictions</li>
                              <li>leaderboard records</li>
                              <li>gallery items</li>
                              <li>standings</li>
                              <li>related event data</li>
                            </ul>
                            <p className="font-medium text-destructive">This action cannot be undone.</p>
                          </div>
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={() => handleDelete(ev.id)}
                        >
                          Delete permanently
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
