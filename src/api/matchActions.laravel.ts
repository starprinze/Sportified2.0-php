import type { MatchStatus } from "@/lib/matchLifecycle";
import { http, httpData } from "./http/client";
import { notAvailable, orgForMatch, type MatchDto } from "./matches.laravel.shared";

const PHASES = ["halftime", "break", "extra_time", "penalties"];

/** Maps the UI's status choices onto the server's explicit actions. Nothing here finishes a match except "completed". */
export async function setMatchStatus(matchId: string, status: MatchStatus): Promise<void> {
  const base = `/organisations/${await orgForMatch(matchId)}/matches/${matchId}`;
  if (status === "cancelled") return void (await http(`${base}/cancel`, { method: "POST", body: { reason: "Cancelled by organiser" } }));
  if (status === "completed") return void (await http(`${base}/finish`, { method: "POST", body: {} }));
  if (status === "live" || PHASES.includes(status)) {
    const m = await httpData<MatchDto>(base);
    if (m.status === "upcoming") await http(`${base}/start`, { method: "POST" });
    await http(`${base}/phase`, { method: "PUT", body: { phase: status } });
    return;
  }
  if (status === "pending") {
    const m = await httpData<MatchDto>(base);
    if (m.status === "upcoming") return;
  }
  notAvailable(`Setting a match to "${status}"`);
}

export async function recordWalkover(): Promise<void> {
  notAvailable("Walkovers");
}
