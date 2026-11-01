import { useEffect, useState } from "react";
import { Camera, ExternalLink, Save } from "lucide-react";
import { toast } from "sonner";
import { getPublicSettings, savePublicSettings } from "@/api/settings";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LoadingState, PageHeader } from "@/components/system";
import { clearCloudinaryConfigCache } from "@/lib/cloudinary";

const CLOUD_KEY = "cloudinary_cloud_name";
const PRESET_KEY = "cloudinary_upload_preset";

export default function AdminSettings() {
  const [cloudName, setCloudName] = useState("");
  const [preset, setPreset] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const map = await getPublicSettings([CLOUD_KEY, PRESET_KEY]).catch(() => ({} as Record<string, string | null>));
      setCloudName(map[CLOUD_KEY] ?? "");
      setPreset(map[PRESET_KEY] ?? "");
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await savePublicSettings({
        [CLOUD_KEY]: cloudName.trim().slice(0, 100) || null,
        [PRESET_KEY]: preset.trim().slice(0, 100) || null,
      });
      clearCloudinaryConfigCache();
      toast.success("Settings saved");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <PageHeader kicker="Super Admin" title="Settings" description="Platform-wide configuration." />

      <section aria-labelledby="cloudinary" className="border border-border bg-card p-5 sm:p-6">
        <div className="mb-1 flex items-center gap-2">
          <Camera className="h-5 w-5 text-muted-foreground" aria-hidden />
          <h2 id="cloudinary" className="font-headline text-2xl">Gallery uploads</h2>
        </div>
        <p className="mb-5 text-sm text-muted-foreground">
          Photo uploads use Cloudinary. These two values are public, so they are safe to store here. Never enter an API secret.
        </p>

        {loading ? (
          <LoadingState rows={2} label="Loading settings" />
        ) : (
          <div className="space-y-4">
            <div>
              <Label htmlFor="cn">Cloud name</Label>
              <Input id="cn" value={cloudName} onChange={(e) => setCloudName(e.target.value)} placeholder="e.g. demo" maxLength={100} />
              <p className="mt-1 text-xs text-muted-foreground">
                Shown in your Cloudinary dashboard, top left under your account name.
              </p>
            </div>
            <div>
              <Label htmlFor="up">Unsigned upload preset</Label>
              <Input id="up" value={preset} onChange={(e) => setPreset(e.target.value)} placeholder="e.g. sportified_unsigned" maxLength={100} />
              <p className="mt-1 text-xs text-muted-foreground">
                In Cloudinary, go to Settings, Upload, Add upload preset, and set Signing Mode to <strong>Unsigned</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <a
                href="https://console.cloudinary.com/settings/upload"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                Open Cloudinary upload settings <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
              <Button onClick={save} disabled={saving} className="gap-1.5">
                <Save className="h-4 w-4" aria-hidden /> {saving ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
