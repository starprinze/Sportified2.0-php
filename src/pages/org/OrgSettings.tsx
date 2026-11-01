import { useCallback, useEffect, useState } from "react";
import { Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import {
  changeMemberRole, getOrganizationProfile, listOrganizationMembers, removeMember, updateOrganization, type MemberRecord,
} from "@/api/organizations";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, LoadingState, PageHeader, StatusChip } from "@/components/system";

const ORG_ROLES = ["organizer", "staff", "referee", "media", "volunteer", "viewer"] as const;

function MembersPanel({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setMembers(await listOrganizationMembers(orgId).catch(() => []));
    setLoading(false);
  }, [orgId]);

  useEffect(() => { if (orgId) void load(); }, [orgId, load]);

  const changeRole = async (id: string, role: string) => {
    try {
      await changeMemberRole(id, role);
      toast.success("Role updated");
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this member?")) return;
    try {
      await removeMember(id);
      toast.success("Member removed");
      void load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <section aria-labelledby="members" className="space-y-3 border border-border bg-card p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <Users className="h-5 w-5 text-muted-foreground" aria-hidden />
        <h2 id="members" className="font-headline text-2xl">Team members</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Organizers manage everything and staff enter scores. Referees, media and volunteers get access limited to their work.
      </p>
      {loading ? (
        <LoadingState rows={2} label="Loading members" />
      ) : members.length === 0 ? (
        <EmptyState title="No members yet" description="Super Admins can add members from Users." />
      ) : (
        <ul className="divide-y divide-border border border-border">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <span className="min-w-[120px] flex-1 truncate text-sm">{m.username ?? m.user_id.slice(0, 8)}</span>
              {canManage ? (
                <Select value={m.role} onValueChange={(v) => changeRole(m.id, v)}>
                  <SelectTrigger className="h-8 w-[140px] text-xs capitalize" aria-label={`Role for ${m.username ?? "member"}`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ORG_ROLES.map((r) => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <StatusChip className="capitalize">{m.role}</StatusChip>
              )}
              {canManage && (
                <button onClick={() => remove(m.id)} className="text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Remove ${m.username ?? "member"}`}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function OrgSettings() {
  const { managedOrgId, orgRole, refreshRole } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const canEdit = orgRole === "owner";

  useEffect(() => {
    const load = async () => {
      if (!managedOrgId) {
        setLoading(false);
        return;
      }
      const data = await getOrganizationProfile(managedOrgId).catch(() => null);
      if (data) {
        setName(data.name ?? "");
        setDescription(data.description ?? "");
        setSlug(data.slug ?? "");
      }
      setLoading(false);
    };
    void load();
  }, [managedOrgId]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managedOrgId) return;
    if (!name.trim()) return toast.error("Enter a name");
    setSaving(true);
    try {
      await updateOrganization(managedOrgId, { name, description });
      toast.success("Organization updated");
      await refreshRole();
    } catch (err) {
      toast.error((err as Error).message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState rows={3} label="Loading settings" />;

  if (!managedOrgId) {
    return <EmptyState title="No organization yet" description="You don't manage an organization. Create one from your dashboard." />;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader kicker="Organization" title="Settings" description="Your organization's public profile and team." />

      <section aria-labelledby="profile" className="border border-border bg-card p-5 sm:p-6">
        <h2 id="profile" className="sr-only">Organization profile</h2>
        <form onSubmit={save} className="space-y-4">
          <div>
            <Label htmlFor="org-name">Name</Label>
            <Input id="org-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} />
          </div>
          <div>
            <Label>Handle</Label>
            <div className="mt-1 flex items-center gap-2">
              <StatusChip>/{slug}</StatusChip>
              <span className="text-xs text-muted-foreground">Permanent identifier</span>
            </div>
          </div>
          <div>
            <Label htmlFor="org-desc">Description</Label>
            <Textarea id="org-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} disabled={!canEdit} placeholder="What does your organization run?" />
          </div>
          {canEdit ? (
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          ) : (
            <p className="text-sm text-muted-foreground">Only the organization owner can edit these settings.</p>
          )}
        </form>
      </section>

      <MembersPanel orgId={managedOrgId} canManage={orgRole === "owner" || orgRole === "organizer"} />
    </div>
  );
}
