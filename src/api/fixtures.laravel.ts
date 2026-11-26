import { http, httpData } from "./http/client";
import type { FixtureDetails, FixtureFormat } from "./fixtures.pure";
import { notAvailable, orgForMatch, orgMatchesOfEvent, type MatchDto } from "./matches.laravel.shared";
import { orgFor as orgForEvent } from "./events.laravel";

// Laravel implementation of the fixture engine. The server generates fixtures from the event's active entries, advances
// winners and enforces the lifecycle; the browser only asks. Formats the server cannot generate return a clear error.

const matchUrl = async (id: string) => `/organisations/${await orgForMatch(id)}/matches/${id}`;

/** `teamIds` is ignored: the server uses the event's active entries. */
export async function generateFixtures(eventId: string, _teamIds: string[], format: FixtureFormat = "single_elim"): Promise<void> {
  await http(`/organisations/${await orgForEvent(eventId)}/events/${eventId}/fixtures`, { method: "POST", body: { format } });
}

/** Clears upcoming, unlocked fixtures. Refused by the server once any result exists. */
export async function resetFixtures(eventId: string): Promise<void> {
  await generateFixtures(eventId, [], "custom");
}

/** Live score entry; starts the match first when it has not started. Never finishes it. */
export async function submitScore(matchId: string, scoreA: number, scoreB: number): Promise<void> {
  const url = await matchUrl(matchId);
  const m = await httpData<MatchDto>(url);
  if (m.status === "upcoming") await http(`${url}/start`, { method: "POST" });
  await http(`${url}/score`, { method: "PUT", body: { score_a: scoreA, score_b: scoreB } });
}

export async function startMatch(matchId: string): Promise<void> {
  await http(`${await matchUrl(matchId)}/start`, { method: "POST" });
}

/** A finished result cannot be silently reopened: it is corrected (with a reason) instead. */
export async function reopenMatch(): Promise<void> {
  notAvailable("Reopening a match (use a result correction)");
}

export async function finishMatch(matchId: string, scoreA?: number, scoreB?: number): Promise<void> {
  const url = await matchUrl(matchId);
  if (scoreA != null && scoreB != null) await submitScore(matchId, scoreA, scoreB);
  await http(`${url}/finish`, { method: "POST", body: {} });
}

export async function cancelMatch(matchId: string): Promise<void> {
  await http(`${await matchUrl(matchId)}/cancel`, { method: "POST", body: { reason: "Cancelled by organiser" } });
}

export async function createManualMatch(eventId: string, details: FixtureDetails = {}): Promise<void> {
  const org = await orgForEvent(eventId);
  await http(`/organisations/${org}/events/${eventId}/matches`, {
    method: "POST",
    body: { team_a: details.team_a_id, team_b: details.team_b_id, round: details.round, bracket: details.bracket, venue: details.venue ?? null, scheduled_at: details.scheduled_at ?? null },
  });
}

/** Venue and time only; changing the teams of a fixture is not supported by the server. */
export async function updateFixture(matchId: string, details: FixtureDetails): Promise<void> {
  if (details.team_a_id !== undefined || details.team_b_id !== undefined) notAvailable("Changing a fixture's teams");
  await http(await matchUrl(matchId), { method: "PATCH", body: { venue: details.venue, scheduled_at: details.scheduled_at } });
}

export async function swapHomeAway(): Promise<void> {
  notAvailable("Swapping home and away");
}

export async function deleteFixture(matchId: string): Promise<void> {
  await http(await matchUrl(matchId), { method: "DELETE" });
}

export async function setFixtureLock(matchId: string, locked: boolean): Promise<void> {
  await http(await matchUrl(matchId), { method: "PATCH", body: { locked } });
}

export async function generateNextSwissRound(): Promise<void> {
  notAvailable("Swiss rounds");
}

/** The server advances winners when a match finishes; there is nothing for the browser to do. */
export async function advanceWinner(): Promise<void> {}
export async function dropLoser(): Promise<void> {}

export { orgMatchesOfEvent };
