import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EmptyState, ErrorState, LiveBadge, LoadingState, ScorePlate, SegmentedControl, StatusChip, SuccessState, ThemeSelector } from "./index";
import { ThemeProvider } from "@/hooks/useTheme";

afterEach(cleanup);

describe("ScorePlate", () => {
  it("shows names and score, the cut motif, and a live badge only when live", () => {
    const { rerender } = render(<ScorePlate teamA="Alpha" teamB="Bravo" scoreA={3} scoreB={1} meta="Round 1" />);
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByTestId("score-plate").className).toMatch(/\bcut\b/);
    expect(screen.getByTestId("score-plate")).toHaveTextContent("3");
    expect(screen.queryByTestId("live-badge")).toBeNull();
    rerender(<ScorePlate teamA="Alpha" teamB="Bravo" scoreA={3} scoreB={1} live />);
    expect(screen.getByTestId("live-badge")).toBeInTheDocument();
  });
  it("treats missing scores as 0 and can show vs for upcoming fixtures", () => {
    const { rerender } = render(<ScorePlate teamA="A" teamB="B" scoreA={null} scoreB={undefined} />);
    expect(screen.getByTestId("score-plate")).toHaveTextContent("0 – 0");
    rerender(<ScorePlate teamA="A" teamB="B" scoreA={null} scoreB={null} upcoming />);
    expect(screen.getByText("vs")).toBeInTheDocument();
  });
});

describe("chips and badges", () => {
  it("StatusChip is never cut; LiveBadge uses the live token", () => {
    render(<><StatusChip tone="live">Live</StatusChip><LiveBadge /></>);
    expect(screen.getByText("Live", { selector: "span.inline-flex.border" }).className).not.toMatch(/\bcut\b/);
    expect(screen.getByTestId("live-badge").className).toMatch(/text-live/);
  });
});

describe("SegmentedControl", () => {
  const opts = [{ value: "a", label: "A" }, { value: "b", label: "B" }, { value: "c", label: "C" }];
  it("is an accessible radiogroup with arrow-key selection that wraps", () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Pick" value="a" onChange={onChange} options={opts} />);
    expect(screen.getByRole("radiogroup", { name: "Pick" })).toBeInTheDocument();
    const a = screen.getByRole("radio", { name: "A" });
    expect(a).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "B" })).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(a, { key: "ArrowRight" }); expect(onChange).toHaveBeenLastCalledWith("b");
    fireEvent.keyDown(a, { key: "ArrowLeft" }); expect(onChange).toHaveBeenLastCalledWith("c");
  });
});

describe("ThemeSelector", () => {
  beforeEach(() => {
    localStorage.clear();
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  });
  it("offers Light, Dark and System, defaults to System, and remembers a choice", () => {
    render(<ThemeProvider><ThemeSelector /></ThemeProvider>);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Light", "Dark", "System"]);
    expect(screen.getByRole("radio", { name: "System" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(localStorage.getItem("sportified-theme")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});

describe("state components", () => {
  it("EmptyState offers an action", () => {
    const fn = vi.fn(); render(<EmptyState title="No events yet" description="Create one." action={{ label: "New event", onClick: fn }} />);
    fireEvent.click(screen.getByRole("button", { name: "New event" })); expect(fn).toHaveBeenCalled();
  });
  it("ErrorState is announced as an alert and retries", () => {
    const fn = vi.fn(); render(<ErrorState description="Check your connection." onRetry={fn} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/something went wrong/i);
    fireEvent.click(screen.getByRole("button", { name: /try again/i })); expect(fn).toHaveBeenCalled();
  });
  it("LoadingState is a busy status region with the requested number of rows", () => {
    const { container } = render(<LoadingState rows={4} label="Loading fixtures" />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Loading fixtures…")).toBeInTheDocument();
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(4);
  });
  it("SuccessState confirms with a status role", () => {
    render(<SuccessState title="Event saved" />); expect(screen.getByRole("status")).toHaveTextContent("Event saved");
  });
});
