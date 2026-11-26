// Pure fixture helpers (no backend): shared by every implementation.

export type FixtureFormat =
  | "single_elim"
  | "double_elim"
  | "round_robin"
  | "league"
  | "group_knockout"
  | "swiss"
  | "custom";

/** Knockout brackets where winners propagate to a later fixture. */
export const KNOCKOUT_BRACKETS = ["main", "knockout", "winners", "losers", "grand_final"];

export function isKnockoutBracket(bracket: string | null | undefined, format?: string) {
  const b = bracket ?? "main";
  if (b === "group") return false;
  if (b === "winners" || b === "losers" || b === "grand_final" || b === "knockout") return true;
  // "main" is only a knockout when the event format is elimination-based.
  return !format || format === "single_elim" || format === "double_elim" || format === "group_knockout";
}

export type MatchResult = "team_a" | "team_b" | "draw";

/**
 * Pure outcome resolver — decides the result of a match from its scores.
 * Draws are only legal when the sport allows them AND the fixture is not a
 * knockout tie (a knockout must produce a winner).
 */
export function resolveOutcome(
  scoreA: number,
  scoreB: number,
  opts: { allowsDraw: boolean; knockout: boolean; winnerBy?: "higher" | "lower" },
): MatchResult {
  if (scoreA === scoreB) {
    if (opts.knockout || !opts.allowsDraw) {
      throw new Error(
        opts.knockout
          ? "Knockout matches cannot end in a draw — decide it on extra time or penalties."
          : "This sport does not allow draws — enter a decisive score.",
      );
    }
    return "draw";
  }
  const aWins = opts.winnerBy === "lower" ? scoreA < scoreB : scoreA > scoreB;
  return aWins ? "team_a" : "team_b";
}

export interface FixtureDetails {
  team_a_id?: string | null;
  team_b_id?: string | null;
  round?: number;
  match_number?: number;
  venue?: string | null;
  scheduled_at?: string | null;
  bracket?: string;
  label?: string | null;
}

/** Pure Swiss pairing: ranked team ids + already-played pairs -> next round pairs. */
export function swissPairings(
  rankedTeamIds: string[],
  playedPairs: Array<[string, string]>,
): Array<[string, string | null]> {
  const key = (a: string, b: string) => [a, b].sort().join("|");
  const played = new Set(playedPairs.map(([a, b]) => key(a, b)));
  const pool = [...rankedTeamIds];
  const out: Array<[string, string | null]> = [];

  while (pool.length > 1) {
    const a = pool.shift()!;
    let idx = pool.findIndex((b) => !played.has(key(a, b)));
    if (idx === -1) idx = 0; // rematch unavoidable — take the nearest opponent
    const b = pool.splice(idx, 1)[0];
    out.push([a, b]);
  }
  if (pool.length === 1) out.push([pool[0], null]);
  return out;
}

