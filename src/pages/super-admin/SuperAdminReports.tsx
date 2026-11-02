import { useEffect, useState } from "react";
import { listEventsForReports } from "@/api/events";
import { downloadExportedFile, exportEventFile } from "@/api/exports";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Download, FileText } from "lucide-react";
import { EmptyState, PageHeader, StatusChip } from "@/components/system";
import { errMsg } from "@/lib/errors";

interface EventRow {
  id: string;
  name: string;
  sport: string;
  status: string;
  start_date: string;
}

export default function SuperAdminReports() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setEvents(await listEventsForReports<EventRow>().catch(() => []));
    };
    void load();
  }, []);

  const exportAll = () => {
    const header = ["Name", "Sport", "Status", "Start date"];
    const rows = events.map((e) => [e.name, e.sport, e.status, e.start_date]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "sportified-events.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportEvent = async (id: string) => {
    setBusyId(id);
    try {
      downloadExportedFile(await exportEventFile(id, "excel"));
      toast.success("Export ready");
    } catch (e) {
      toast.error(errMsg(e, "Export failed"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-5xl">
      <PageHeader
        kicker="Super Admin"
        title="Reports"
        description="Export platform data for any tournament."
        actions={
          <Button onClick={exportAll} variant="outline" disabled={events.length === 0} className="gap-2">
            <Download className="h-4 w-4" aria-hidden /> Export all events (CSV)
          </Button>
        }
      />

      {events.length === 0 ? (
        <EmptyState icon={<FileText className="h-8 w-8" aria-hidden />} title="No events to report on" description="Events appear here once organizations create them." />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card">
          {events.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{e.name}</div>
                <div className="text-xs text-muted-foreground">{e.sport} · {new Date(e.start_date).toLocaleDateString()}</div>
              </div>
              <StatusChip className="hidden capitalize sm:inline-flex">{e.status}</StatusChip>
              <Button size="sm" variant="outline" disabled={busyId === e.id} onClick={() => exportEvent(e.id)} className="gap-1.5">
                <Download className="h-4 w-4" aria-hidden /> {busyId === e.id ? "Exporting…" : "Export"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
