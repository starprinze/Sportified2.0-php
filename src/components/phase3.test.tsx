import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Providers, guest } from "@/test/navHarness";
import { MatchPlateCard, type MatchPlateData } from "./MatchPlateCard";
import { LiveStreamIdsContext } from "@/lib/streamContext";
import { AuthShell } from "./AuthShell";
import { FeatureBand, PageHeader } from "./system";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => guest() }));
afterEach(cleanup);

const match = (over: Partial<MatchPlateData> = {}): MatchPlateData => ({
  id: "m1", event_id: "e1", round: 2, match_number: 5, status: "pending", score_a: null, score_b: null,
  team_a: { name: "Alpha" }, team_b: { name: "Bravo" }, ...over,
});
const card = (m: MatchPlateData, live = false) =>
  render(
    <MemoryRouter>
      <LiveStreamIdsContext.Provider value={new Set(live ? [m.id] : [])}><MatchPlateCard match={m} /></LiveStreamIdsContext.Provider>
    </MemoryRouter>,
  );

describe("MatchPlateCard", () => {
  it("links to the tournament page", () => {
    card(match()); expect(screen.getByRole("link")).toHaveAttribute("href", "/events/e1");
  });
  it("upcoming: shows vs, an Upcoming chip and the prediction deadline; never a score", () => {
    card(match({ prediction_deadline: "2026-11-01T10:00:00Z" }));
    expect(screen.getByText("vs")).toBeInTheDocument();
    expect(screen.getByText("Upcoming")).toBeInTheDocument();
    expect(screen.getByText(/predictions close/i)).toBeInTheDocument();
    expect(screen.queryByTestId("live-badge")).toBeNull();
  });
  it("live: shows the live badge and score, no status chip", () => {
    card(match({ status: "live", score_a: 3, score_b: 2 }));
    expect(screen.getByTestId("live-badge")).toBeInTheDocument();
    expect(screen.getByTestId("score-plate")).toHaveTextContent("3 – 2");
    expect(screen.queryByText("Upcoming")).toBeNull();
  });
  it("completed: shows Final and the result", () => {
    card(match({ status: "completed", score_a: 1, score_b: 0 }));
    expect(screen.getByText("Final")).toBeInTheDocument();
    expect(screen.getByTestId("score-plate")).toHaveTextContent("1 – 0");
  });
  it("handles unassigned teams and shows the stream marker only when provided", () => {
    const { unmount } = card(match({ team_a: null, team_b: null })); expect(screen.getAllByText("TBD")).toHaveLength(2);
    expect(screen.queryByTestId("stream-live-chip")).toBeNull(); unmount();
    card(match(), true); expect(screen.getByTestId("stream-live-chip")).toBeInTheDocument();
  });
});

describe("AuthShell", () => {
  it("frames auth pages with the wordmark, theme switching and the form", () => {
    render(<Providers><AuthShell><form aria-label="auth form">fields</form></AuthShell></Providers>);
    expect(screen.getByRole("form", { name: "auth form" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /sportified home/i }).length).toBeGreaterThan(0);
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    fireEvent.click(within(group).getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});

describe("FeatureBand and PageHeader", () => {
  it("FeatureBand always uses the dark tokens and the titanium rule", () => {
    render(<FeatureBand><p>band</p></FeatureBand>);
    const el = screen.getByText("band").closest("section")!;
    expect(el.className).toMatch(/\bdark\b/); expect(el.className).toMatch(/rule-titanium/);
  });
  it("PageHeader renders one h1 with the display face, plus description and actions", () => {
    render(<PageHeader kicker="Browse" title="Tournaments" description="All events" actions={<button>Act</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Tournaments" }).className).toMatch(/font-headline/);
    expect(screen.getByText("All events")).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Act" })).toBeInTheDocument();
  });
});
