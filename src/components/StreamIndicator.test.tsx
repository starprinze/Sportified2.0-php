import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BracketView, type MatchRow } from "./BracketView";
import { LiveStreamIdsContext } from "@/lib/streamContext";

afterEach(cleanup);

const mk = (id: string, n: number, over: Partial<MatchRow> = {}): MatchRow => ({
  id, round: 1, match_number: n, team_a_id: "a", team_b_id: "b", score_a: null, score_b: null,
  winner_id: null, status: "pending",
  team_a: { id: "a", name: `Alpha${n}` }, team_b: { id: "b", name: `Bravo${n}` }, winner: null, ...over,
});

const renderBracket = (ids?: string[]) =>
  render(
    <MemoryRouter>
      {ids ? (
        <LiveStreamIdsContext.Provider value={new Set(ids)}>
          <BracketView matches={[mk("m1", 1), mk("m2", 2)]} />
        </LiveStreamIdsContext.Provider>
      ) : (
        <BracketView matches={[mk("m1", 1), mk("m2", 2)]} />
      )}
    </MemoryRouter>,
  );

describe("stream live indicator on match cards", () => {
  it("shows nothing by default, so existing pages render exactly as before", () => {
    renderBracket();
    expect(screen.queryByTestId("stream-live-chip")).toBeNull();
    expect(screen.getByText("Alpha1")).toBeInTheDocument();
  });

  it("marks only the matches whose stream is enabled and Live", () => {
    renderBracket(["m2"]);
    expect(screen.getAllByTestId("stream-live-chip")).toHaveLength(1);
    expect(screen.getByTestId("stream-live-chip").closest("div")?.textContent).toMatch(/Match 2/);
  });

  it("does not change the match's own status — a pending match with a live stream is still Upcoming", () => {
    renderBracket(["m1"]);
    expect(screen.getAllByText(/upcoming/i).length).toBe(2);
  });
});
