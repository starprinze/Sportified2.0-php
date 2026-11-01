import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PLAYER_LOAD_TIMEOUT_MS, YouTubeLivePlayer } from "./YouTubeLivePlayer";

const ID = "dQw4w9WgXcQ";
const OTHER = "abcdefghijk";

afterEach(cleanup);

describe("YouTubeLivePlayer", () => {
  it("embeds the official player for the given video id with safe attributes and no autoplay", () => {
    render(<YouTubeLivePlayer videoId={ID} status="live" title="Alpha vs Bravo" />);
    const frame = screen.getByTestId("yt-player-frame") as HTMLIFrameElement;
    const src = frame.getAttribute("src")!;
    expect(src.startsWith(`https://www.youtube.com/embed/${ID}`)).toBe(true);
    expect(src).not.toMatch(/autoplay/i);
    expect(frame.getAttribute("allow")).not.toMatch(/autoplay/i);
    expect(frame.getAttribute("allow")).toMatch(/fullscreen/);
    expect(frame).toHaveAttribute("allowfullscreen");
    expect(frame.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
    expect(frame.getAttribute("loading")).toBe("lazy");
    expect(frame.getAttribute("sandbox")).toMatch(/allow-scripts/);
    expect(frame.getAttribute("sandbox")).not.toMatch(/allow-top-navigation/);
    expect(frame.getAttribute("title")).toBe("Alpha vs Bravo live stream");
  });

  it("shows a LIVE badge only for the Live status", () => {
    const { rerender } = render(<YouTubeLivePlayer videoId={ID} status="live" />);
    expect(screen.getByTestId("yt-live-badge")).toBeInTheDocument();
    rerender(<YouTubeLivePlayer videoId={ID} status="ended" />);
    expect(screen.queryByTestId("yt-live-badge")).toBeNull();
    expect(screen.getByTestId("yt-status-badge")).toHaveTextContent(/ended/i);
  });

  it("uses a 16:9 box that can't overflow its container", () => {
    const { container } = render(<YouTubeLivePlayer videoId={ID} status="live" />);
    expect(container.querySelector(".aspect-video")).not.toBeNull();
    expect(container.querySelector("section")?.className).toMatch(/min-w-0/);
    expect(container.querySelector("section")?.className).toMatch(/w-full/);
  });

  it("links out to the original video on YouTube", () => {
    render(<YouTubeLivePlayer videoId={ID} status="live" />);
    const links = screen.getAllByRole("link", { name: /youtube/i });
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      expect(a).toHaveAttribute("href", `https://www.youtube.com/watch?v=${ID}`);
      expect(a).toHaveAttribute("target", "_blank");
      expect(a.getAttribute("rel")).toMatch(/noopener/);
    }
  });

  it("Scheduled: explains status and only loads the iframe when the viewer asks", () => {
    render(<YouTubeLivePlayer videoId={ID} status="scheduled" />);
    expect(screen.getByRole("status")).toHaveTextContent(/hasn't started/i);
    expect(screen.queryByTestId("yt-player-frame")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /load player/i }));
    expect(screen.getByTestId("yt-player-frame")).toBeInTheDocument();
  });

  it("Offline: shows a message and never renders an iframe", () => {
    render(<YouTubeLivePlayer videoId={ID} status="offline" />);
    expect(screen.getByRole("status")).toHaveTextContent(/offline/i);
    expect(screen.queryByTestId("yt-player-frame")).toBeNull();
    expect(screen.queryByRole("button", { name: /load/i })).toBeNull();
  });

  it("Ended: says the broadcast ended and offers to load the recording", () => {
    render(<YouTubeLivePlayer videoId={ID} status="ended" />);
    expect(screen.getByRole("status")).toHaveTextContent(/has ended/i);
    fireEvent.click(screen.getByRole("button", { name: /recording/i }));
    expect(screen.getByTestId("yt-player-frame")).toBeInTheDocument();
  });

  it("does not reload the iframe when status changes from Live to Ended", () => {
    const { rerender } = render(<YouTubeLivePlayer videoId={ID} status="live" />);
    const before = screen.getByTestId("yt-player-frame");
    rerender(<YouTubeLivePlayer videoId={ID} status="ended" />);
    expect(screen.getByTestId("yt-player-frame")).toBe(before);
  });

  it("swaps to the new video when the id changes", () => {
    const { rerender } = render(<YouTubeLivePlayer videoId={ID} status="live" />);
    rerender(<YouTubeLivePlayer videoId={OTHER} status="live" />);
    expect(screen.getByTestId("yt-player-frame").getAttribute("src")).toContain(`/embed/${OTHER}`);
  });

  it("renders nothing for an invalid video id (never builds a URL from untrusted input)", () => {
    const { container } = render(<YouTubeLivePlayer videoId={'x"><script>'} status="live" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("YouTubeLivePlayer — load failure", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows an unavailable state with a YouTube link if the player never loads", () => {
    render(<YouTubeLivePlayer videoId={ID} status="live" />);
    expect(screen.getByTestId("yt-player-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("yt-player-unavailable")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(PLAYER_LOAD_TIMEOUT_MS + 10);
    });
    const box = screen.getByTestId("yt-player-unavailable");
    expect(box).toHaveTextContent(/couldn't be loaded/i);
    expect(box.querySelector("a")).toHaveAttribute("href", `https://www.youtube.com/watch?v=${ID}`);
  });

  it("does not show the unavailable state when the iframe loads in time", () => {
    render(<YouTubeLivePlayer videoId={ID} status="live" />);
    fireEvent.load(screen.getByTestId("yt-player-frame"));
    act(() => {
      vi.advanceTimersByTime(PLAYER_LOAD_TIMEOUT_MS * 2);
    });
    expect(screen.queryByTestId("yt-player-unavailable")).toBeNull();
    expect(screen.queryByTestId("yt-player-loading")).toBeNull();
  });
});
