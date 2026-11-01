import { useCallback, useEffect, useState } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createOrganization, deleteOrganization, listOrganizationsWithEventCounts, updateOrganization, type OrganizationRecord,
} from "@/api/organizations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState, LoadingState, PageHeader, StatusChip } from "@/components/system";

export default function AdminOrganizations() {
  const [orgs, setOrgs] = useState<OrganizationRecord[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<OrganizationRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setOrgs(await listOrganizationsWithEventCounts());
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openCreate = () => { setEditing(null); setName(""); setDescription(""); setOpen(true); };
  const openEdit = (o: OrganizationRecord) => { setEditing(o); setName(o.name); setDescription(o.description ?? ""); setOpen(true); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Enter a name");
    try {
      if (editing) {
        await updateOrganization(editing.id, { name, description });
        toast.success("Organization updated");
      } else {
        await createOrganization({ name, description });
        toast.success("Organization created");
      }
      setOpen(false);
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const remove = async (o: OrganizationRecord) => {
    if (!confirm(`Delete "${o.name}"? Its events will be detached.`)) return;
    try {
      await deleteOrganization(o.id);
      toast.success("Deleted");
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="max-w-5xl">
      <PageHeader
        kicker="Super Admin"
        title="Organizations"
        description="Every organization on the platform."
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreate} className="gap-1.5"><Plus className="h-4 w-4" aria-hidden /> New organization</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing ? "Edit organization" : "Create organization"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={save} className="space-y-4">
                <div>
                  <Label htmlFor="org-name">Name</Label>
                  <Input id="org-name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div>
                  <Label htmlFor="org-desc">Description</Label>
                  <Textarea id="org-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
                </div>
                <DialogFooter>
                  <Button type="submit">{editing ? "Save changes" : "Create organization"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {loading ? (
        <LoadingState rows={3} label="Loading organizations" />
      ) : orgs.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-8 w-8" aria-hidden />}
          title="No organizations yet"
          description="Create the first organization to start hosting tournaments."
          action={{ label: "New organization", onClick: openCreate }}
        />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card">
          {orgs.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-bold">{o.name}</h2>
                  <StatusChip>{o.eventCount} {o.eventCount === 1 ? "event" : "events"}</StatusChip>
                </div>
                <p className="truncate text-sm text-muted-foreground">{o.description ?? o.slug}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="ghost" size="icon" onClick={() => openEdit(o)} aria-label={`Edit ${o.name}`}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" onClick={() => remove(o)} aria-label={`Delete ${o.name}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
