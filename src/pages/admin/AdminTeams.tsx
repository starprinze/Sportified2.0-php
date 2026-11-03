import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { listScopedEvents } from "@/api/events";
import { addTeam as createTeam, listEventTeams, removeTeam as deleteTeam, updateTeam, uploadTeamLogo } from "@/api/teams";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/system";
import { Plus, Trash2, Users, Upload, Pencil, ExternalLink, ImageOff } from "lucide-react";

interface Event {
  id: string;
  name: string;
}
interface Team {
  id: string;
  name: string;
  captain: string;
  department: string;
  logo_url: string | null;
  roster: string | null;
}

export default function AdminTeams() {
  const { isSuperAdmin, managedOrgId } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [eventsPhase, setEventsPhase] = useState<"loading" | "ready" | "error">("loading");
  const [eventId, setEventId] = useState<string>("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamsPhase, setTeamsPhase] = useState<"loading" | "ready" | "error">("ready");
  const [name, setName] = useState("");
  const [captain, setCaptain] = useState("");
  const [department, setDepartment] = useState("");
  const [adding, setAdding] = useState(false);

  const [editing, setEditing] = useState<Team | null>(null);
  const [editName, setEditName] = useState("");
  const [editCaptain, setEditCaptain] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editRoster, setEditRoster] = useState("");
  const [editLogoUrl, setEditLogoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadEvents = useCallback(async () => {
    setEventsPhase("loading");
    try {
      const list = await listScopedEvents<Event>({ organizationId: !isSuperAdmin ? managedOrgId : null, newestFirst: true });
      setEvents(list);
      setEventId((curr) => curr || list[0]?.id || "");
      setEventsPhase("ready");
    } catch {
      setEventsPhase("error");
    }
  }, [isSuperAdmin, managedOrgId]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const loadTeams = useCallback(async () => {
    if (!eventId) {
      setTeams([]);
      return;
    }
    setTeamsPhase("loading");
    try {
      setTeams(await listEventTeams<Team>(eventId));
      setTeamsPhase("ready");
    } catch {
      setTeamsPhase("error");
    }
  }, [eventId]);

  useEffect(() => {
    void loadTeams();
  }, [loadTeams]);

  const addTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId) return;
    setAdding(true);
    try {
      await createTeam({ eventId, name, captain, department });
    } catch (err) {
      setAdding(false);
      return toast.error((err as Error).message);
    }
    setAdding(false);
    toast.success("Team added");
    setName("");
    setCaptain("");
    setDepartment("");
    void loadTeams();
  };

  const removeTeam = async (id: string) => {
    if (!confirm("Remove team?")) return;
    try {
      await deleteTeam(id);
      toast.success("Removed");
      void loadTeams();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const openEdit = (t: Team) => {
    setEditing(t);
    setEditName(t.name);
    setEditCaptain(t.captain);
    setEditDepartment(t.department);
    setEditRoster(t.roster ?? "");
    setEditLogoUrl(t.logo_url ?? null);
  };

  const onLogoChange = async (file: File) => {
    if (!editing) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be under 2MB");
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }
    setUploading(true);
    try {
      setEditLogoUrl(await uploadTeamLogo(editing.id, file));
      toast.success("Logo uploaded");
    } catch (e) {
      toast.error((e as Error).message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const removeLogo = () => setEditLogoUrl(null);

  const saveEdit = async () => {
    if (!editing) return;
    if (!editName.trim() || !editCaptain.trim() || !editDepartment.trim()) {
      toast.error("Name, captain, and department are required");
      return;
    }
    setSaving(true);
    try {
      await updateTeam(editing.id, {
        name: editName.trim().slice(0, 100),
        captain: editCaptain.trim().slice(0, 100),
        department: editDepartment.trim().slice(0, 100),
        roster: editRoster.trim().slice(0, 4000) || null,
        logo_url: editLogoUrl,
      });
    } catch (err) {
      setSaving(false);
      return toast.error((err as Error).message);
    }
    setSaving(false);
    toast.success("Team updated");
    setEditing(null);
    void loadTeams();
  };

  const initials = (n: string) =>
    n
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();

  const rosterCount = editRoster.split(/\r?\n/).filter((s) => s.trim()).length;

  return (
    <div className="max-w-6xl">
      <PageHeader title="Teams" description="Register teams and manage logos and rosters for an event." />

      {eventsPhase === "loading" ? (
        <LoadingState rows={2} label="Loading events" />
      ) : eventsPhase === "error" ? (
        <ErrorState title="Could not load events" description="Check your connection and try again." onRetry={loadEvents} />
      ) : events.length === 0 ? (
        <EmptyState icon={<Users className="h-8 w-8" aria-hidden />} title="Create an event first" description="Teams are registered into an event." />
      ) : (
        <>
          <div className="mb-6 max-w-xs">
            <Label htmlFor="team-event">Event</Label>
            <Select value={eventId} onValueChange={setEventId}>
              <SelectTrigger id="team-event">
                <SelectValue placeholder="Select event" />
              </SelectTrigger>
              <SelectContent>
                {events.map((e) => (
                  <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {eventId && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <section aria-labelledby="register" className="h-fit border border-border bg-card p-5">
                <h2 id="register" className="font-headline mb-4 text-2xl">Register team</h2>
                <form onSubmit={addTeam} className="space-y-3">
                  <div>
                    <Label htmlFor="t-name">Team name</Label>
                    <Input id="t-name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="t-captain">Captain</Label>
                    <Input id="t-captain" required maxLength={100} value={captain} onChange={(e) => setCaptain(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="t-dept">Department</Label>
                    <Input id="t-dept" required maxLength={100} value={department} onChange={(e) => setDepartment(e.target.value)} />
                  </div>
                  <Button type="submit" disabled={adding} className="w-full gap-1.5">
                    <Plus className="h-4 w-4" aria-hidden /> {adding ? "Adding…" : "Add team"}
                  </Button>
                  <p className="text-xs text-muted-foreground">Add the logo and roster after creating the team.</p>
                </form>
              </section>

              <section aria-labelledby="registered">
                <h2 id="registered" className="mb-3 flex items-center gap-2 text-sm font-normal text-muted-foreground">
                  <Users className="h-4 w-4" aria-hidden />
                  <span><span className="font-score">{teams.length}</span> {teams.length === 1 ? "team" : "teams"} registered</span>
                </h2>
                {teamsPhase === "loading" ? (
                  <LoadingState rows={3} label="Loading teams" />
                ) : teamsPhase === "error" ? (
                  <ErrorState title="Could not load teams" description="Check your connection and try again." onRetry={loadTeams} />
                ) : teams.length === 0 ? (
                  <EmptyState icon={<Users className="h-8 w-8" aria-hidden />} title="No teams yet" description="Register the first team using the form." />
                ) : (
                  <ul className="divide-y divide-border border border-border bg-card">
                    {teams.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                        <Avatar className="h-10 w-10">
                          {t.logo_url && <AvatarImage src={t.logo_url} alt="" />}
                          <AvatarFallback className="bg-primary text-xs font-bold text-primary-foreground">
                            {initials(t.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{t.name}</div>
                          <div className="truncate text-xs text-muted-foreground">Captain: {t.captain} · {t.department}</div>
                        </div>
                        <Button asChild variant="ghost" size="icon" title="View public profile">
                          <Link to={`/teams/${t.id}`} aria-label={`View ${t.name} public profile`}>
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(t)} aria-label={`Edit ${t.name}`} title="Edit">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => removeTeam(t.id)} aria-label={`Remove ${t.name}`} title="Delete">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit team</DialogTitle>
            <DialogDescription>Update details, upload a logo, and manage the roster.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 ring-2 ring-border">
                {editLogoUrl && <AvatarImage src={editLogoUrl} alt="" />}
                <AvatarFallback className="bg-primary font-bold text-primary-foreground">
                  {initials(editName || "?")}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-1 flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label="Team logo file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onLogoChange(f);
                    e.target.value = "";
                  }}
                />
                <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()} className="gap-1">
                  <Upload className="h-4 w-4" aria-hidden />
                  {uploading ? "Uploading…" : editLogoUrl ? "Replace" : "Upload logo"}
                </Button>
                {editLogoUrl && (
                  <Button type="button" variant="ghost" size="sm" onClick={removeLogo} className="gap-1">
                    <ImageOff className="h-4 w-4" aria-hidden /> Remove
                  </Button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="e-name">Team name</Label>
                <Input id="e-name" maxLength={100} value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="e-dept">Department</Label>
                <Input id="e-dept" maxLength={100} value={editDepartment} onChange={(e) => setEditDepartment(e.target.value)} />
              </div>
            </div>
            <div>
              <Label htmlFor="e-captain">Captain</Label>
              <Input id="e-captain" maxLength={100} value={editCaptain} onChange={(e) => setEditCaptain(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="e-roster">Roster (one player per line)</Label>
              <Textarea
                id="e-roster"
                rows={6}
                maxLength={4000}
                placeholder={"#7 Jordan Lee\n#10 Sam Patel\n…"}
                value={editRoster}
                onChange={(e) => setEditRoster(e.target.value)}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="font-score">{rosterCount}</span> {rosterCount === 1 ? "player" : "players"}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
