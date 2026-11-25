import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ORGANISATION_TYPES, myApplications, resubmitApplication, submitApplication, withdrawApplication, type Application } from "@/api/applications";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LoadingState, PageHeader, StatusChip } from "@/components/system";
import { errMsg } from "@/lib/errors";

const OPEN = ["submitted", "under_review", "needs_info"];
const LABEL: Record<string, string> = {
  submitted: "Submitted", under_review: "Under review", needs_info: "More information needed",
  approved: "Approved", rejected: "Not approved", withdrawn: "Withdrawn",
};

/** Apply to run an organisation on Sportified, and follow the application. Lives outside the organiser area. */
export default function StartOrganisation() {
  const { user, loading: authLoading } = useAuth();
  const [apps, setApps] = useState<Application[] | null>(null);
  const [form, setForm] = useState({ name: "", type: "independent", contact_email: "", description: "", sports: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try { setApps(await myApplications()); } catch (e) { toast.error(errMsg(e, "Could not load your applications")); setApps([]); }
  }, []);
  useEffect(() => { if (user) void load(); }, [user, load]);
  useEffect(() => { if (user?.email) setForm((f) => ({ ...f, contact_email: f.contact_email || user.email || "" })); }, [user]);

  const open = apps?.find((a) => OPEN.includes(a.status));
  const editing = open?.status === "needs_info" ? open : undefined;
  useEffect(() => {
    if (editing) setForm({ name: editing.name, type: editing.type, contact_email: editing.contact_email, description: editing.description ?? "", sports: editing.sports.join(", ") });
  }, [editing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body = { ...form, sports: form.sports.split(",").map((s) => s.trim()).filter(Boolean) };
    try {
      if (editing) await resubmitApplication(editing.id, body); else await submitApplication(body);
      toast.success("Application sent");
      await load();
    } catch (err) { toast.error(errMsg(err, "Could not send the application")); } finally { setSaving(false); }
  };

  const withdraw = async (a: Application) => {
    try { await withdrawApplication(a.id); toast.success("Application withdrawn"); await load(); } catch (err) { toast.error(errMsg(err, "Could not withdraw")); }
  };

  if (authLoading || (user && apps === null)) return <div className="mx-auto max-w-2xl p-6"><LoadingState rows={3} label="Loading" /></div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <PageHeader title="Start an organization" description="Sign in or create an account first." />
        <Button asChild><Link to="/login">Sign in</Link></Button>
      </div>
    );
  }

  const showForm = !open || editing;
  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <PageHeader kicker="Organizers" title="Start an organization" description="Tell us about the organization you want to run tournaments for. A platform administrator reviews each application." />

      {apps?.map((a) => (
        <section key={a.id} aria-label={`Application ${a.name}`} className="mb-4 border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">{a.name}</h2>
            <StatusChip>{LABEL[a.status] ?? a.status}</StatusChip>
          </div>
          {a.decision_note && <p className="mt-2 text-sm text-muted-foreground">Reviewer note: {a.decision_note}</p>}
          {a.status === "approved" && <Button asChild className="mt-3"><Link to="/">Go to your dashboard</Link></Button>}
          {OPEN.includes(a.status) && <Button variant="outline" className="mt-3" onClick={() => withdraw(a)}>Withdraw application</Button>}
        </section>
      ))}

      {showForm && (
        <form onSubmit={submit} className="space-y-4" aria-label="Organization application">
          <div><Label htmlFor="app-name">Organization name</Label><Input id="app-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div>
            <Label htmlFor="app-type">Type</Label>
            <select id="app-type" className="h-10 w-full border border-input bg-background px-3 text-sm" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {ORGANISATION_TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
            </select>
          </div>
          <div><Label htmlFor="app-email">Contact email</Label><Input id="app-email" type="email" required value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} /></div>
          <div><Label htmlFor="app-sports">Sports (comma separated)</Label><Input id="app-sports" value={form.sports} onChange={(e) => setForm({ ...form, sports: e.target.value })} /></div>
          <div><Label htmlFor="app-desc">What will you run?</Label><Textarea id="app-desc" rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <Button type="submit" disabled={saving}>{editing ? "Send updated application" : "Submit application"}</Button>
        </form>
      )}
    </div>
  );
}
