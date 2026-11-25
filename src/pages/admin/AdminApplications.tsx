import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { decideApplication, reviewQueue, type Application } from "@/api/applications";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusChip } from "@/components/system";
import { errMsg } from "@/lib/errors";

/** Super Admin review queue for organization applications. */
export default function AdminApplications() {
  const [apps, setApps] = useState<Application[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try { setApps(await reviewQueue()); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const decide = async (a: Application, action: "approve" | "reject" | "request-info") => {
    const note = notes[a.id]?.trim();
    if (action !== "approve" && !note) return toast.error("Add a note for the applicant first");
    setBusy(a.id);
    try {
      await decideApplication(a.id, action, note);
      toast.success(action === "approve" ? "Approved: organization created" : action === "reject" ? "Rejected" : "Information requested");
      await load();
    } catch (err) { toast.error(errMsg(err, "Could not save the decision")); } finally { setBusy(null); }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader kicker="Super Admin" title="Applications" description="Organizations waiting for a decision." />
      {failed ? <ErrorState title="Could not load applications" onRetry={load} />
        : apps === null ? <LoadingState rows={3} label="Loading applications" />
        : apps.length === 0 ? <EmptyState icon={<ClipboardCheck className="h-8 w-8" aria-hidden />} title="Nothing to review" description="New applications appear here." />
        : (
          <ul className="space-y-4">
            {apps.map((a) => (
              <li key={a.id} className="border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold">{a.name}</h2>
                  <StatusChip>{a.status.replace("_", " ")}</StatusChip>
                </div>
                <p className="text-sm text-muted-foreground">{a.type} · {a.country ?? "no country"} · {a.contact_email} · applicant {a.applicant?.email}</p>
                {a.description && <p className="mt-2 text-sm">{a.description}</p>}
                {a.sports.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Sports: {a.sports.join(", ")}</p>}
                <Textarea className="mt-3" rows={2} placeholder="Note to the applicant (required to reject or ask for information)" aria-label={`Note for ${a.name}`}
                  value={notes[a.id] ?? ""} onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button disabled={busy === a.id} onClick={() => decide(a, "approve")}>Approve</Button>
                  <Button variant="outline" disabled={busy === a.id} onClick={() => decide(a, "request-info")}>Ask for information</Button>
                  <Button variant="outline" disabled={busy === a.id} onClick={() => decide(a, "reject")}>Reject</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
