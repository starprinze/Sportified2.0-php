import { useState } from "react";
import { Building2 } from "lucide-react";
import { toast } from "sonner";
import { createOrganization } from "@/api/organizations";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const STEPS = ["Create organization", "Create an event", "Add teams", "Generate fixtures", "Start a match"];

/** First-run onboarding for a signed-in user who does not manage an organization yet. */
export default function CreateOrganization({ onCreated }: { onCreated?: () => void }) {
  const { user, refreshRole } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!name.trim()) {
      toast.error("Enter an organization name");
      return;
    }
    setSaving(true);
    try {
      await createOrganization({ name, description, ownerId: user.id });
      toast.success("Organization created");
      await refreshRole();
      onCreated?.();
    } catch (err) {
      toast.error((err as Error).message || "Could not create organization");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container max-w-xl py-8 sm:py-12">
      <section aria-labelledby="create-org" className="border border-border bg-card p-6 sm:p-8">
        <div className="mb-5 flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center bg-primary text-primary-foreground">
            <Building2 className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <h1 id="create-org" className="font-headline text-3xl sm:text-4xl">Create your organization</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your organization owns its own events, teams, fixtures and leaderboards.
            </p>
          </div>
        </div>

        <ol className="mb-6 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2" aria-label="What happens next">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span className="font-score grid h-6 w-6 shrink-0 place-items-center border border-border text-xs" aria-hidden>{i + 1}</span>
              <span className={i === 0 ? "text-foreground" : ""}>{s}</span>
            </li>
          ))}
        </ol>

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <Label htmlFor="org-name">Organization name</Label>
            <Input
              id="org-name"
              placeholder="e.g. Delta Sports Club"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="organization"
            />
          </div>
          <div>
            <Label htmlFor="org-desc">Description (optional)</Label>
            <Textarea
              id="org-desc"
              placeholder="What does this organization run?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <Button type="submit" disabled={saving} className="w-full">
            {saving ? "Creating…" : "Create organization"}
          </Button>
        </form>
      </section>
    </div>
  );
}
