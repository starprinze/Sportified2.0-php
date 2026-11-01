import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({
  fetchStreamForMatch: vi.fn(),
  saveStream: vi.fn(),
  removeStream: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("sonner", () => ({ toast: { success: m.toastSuccess, error: m.toastError } }));
vi.mock("@/lib/liveStreams", async (orig) => {
  const actual = await orig<typeof import("@/lib/liveStreams")>();
  return {
    ...actual,
    fetchStreamForMatch: m.fetchStreamForMatch,
    saveStream: m.saveStream,
    removeStream: m.removeStream,
  };
});

import { LiveVideoManager } from "./LiveVideoManager";
import { StreamError } from "@/lib/liveStreams";

const ID = "dQw4w9WgXcQ";
const stream = (over: Record<string, unknown> = {}) => ({
  id: "s1",
  match_id: "m1",
  event_id: "e1",
  youtube_video_id: ID,
  youtube_url: `https://www.youtube.com/watch?v=${ID}`,
  status: "live",
  is_enabled: true,
  updated_at: "2026-10-14T10:00:00+00:00",
  ...over,
});

const renderManager = (onChange = vi.fn()) =>
  render(<LiveVideoManager matchId="m1" matchLabel="Alpha vs Bravo" onChange={onChange} />);

const urlInput = () => screen.getByLabelText(/youtube video link/i) as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  m.fetchStreamForMatch.mockResolvedValue(null);
});
afterEach(cleanup);

describe("LiveVideoManager — add", () => {
  it("shows a loading state, then an empty form for a match without a stream", async () => {
    renderManager();
    expect(screen.getByTestId("lv-loading")).toBeInTheDocument();
    await screen.findByRole("button", { name: /add live video/i });
    expect(urlInput().value).toBe("");
    expect(screen.getByText(/isn't detected from youtube|it isn't detected/i)).toBeInTheDocument();
  });

  it("shows a helpful validation error and does not save an unsupported domain", async () => {
    renderManager();
    await screen.findByRole("button", { name: /add live video/i });
    fireEvent.change(urlInput(), { target: { value: "https://vimeo.com/12345" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/only youtube links/i);
    fireEvent.click(screen.getByRole("button", { name: /add live video/i }));
    expect(m.saveStream).not.toHaveBeenCalled();
  });

  it("rejects pasted iframe HTML with a clear message", async () => {
    renderManager();
    await screen.findByRole("button", { name: /add live video/i });
    fireEvent.change(urlInput(), {
      target: { value: `<iframe src="https://www.youtube.com/embed/${ID}"></iframe>` },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/embed code or html/i);
    fireEvent.click(screen.getByRole("button", { name: /add live video/i }));
    expect(m.saveStream).not.toHaveBeenCalled();
  });

  it("asks for a link when saving with an empty field", async () => {
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: /add live video/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/paste a youtube video link/i);
    expect(m.saveStream).not.toHaveBeenCalled();
  });

  it("saves a valid link, confirms success and tells the parent", async () => {
    const saved = stream({ status: "scheduled" });
    m.saveStream.mockResolvedValue(saved);
    const onChange = vi.fn();
    renderManager(onChange);
    await screen.findByRole("button", { name: /add live video/i });
    fireEvent.change(urlInput(), { target: { value: `https://youtu.be/${ID}` } });
    fireEvent.click(screen.getByRole("button", { name: /add live video/i }));
    await waitFor(() => expect(m.saveStream).toHaveBeenCalledTimes(1));
    expect(m.saveStream.mock.calls[0][0]).toMatchObject({
      matchId: "m1",
      url: `https://youtu.be/${ID}`,
      status: "scheduled",
      isEnabled: true,
      existing: null,
    });
    await waitFor(() => expect(m.toastSuccess).toHaveBeenCalled());
    expect(onChange).toHaveBeenCalledWith(saved);
    expect(m.toastError).not.toHaveBeenCalled();
    // now in "edit" mode showing the stored configuration
    expect(await screen.findByText(/visible to viewers/i)).toBeInTheDocument();
  });

  it("shows a friendly error (and no success) when the save is rejected", async () => {
    m.saveStream.mockRejectedValue(new StreamError("permission"));
    renderManager();
    await screen.findByRole("button", { name: /add live video/i });
    fireEvent.change(urlInput(), { target: { value: `https://youtu.be/${ID}` } });
    fireEvent.click(screen.getByRole("button", { name: /add live video/i }));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith(expect.stringMatching(/don't have permission/i)));
    expect(m.toastSuccess).not.toHaveBeenCalled();
  });
});

describe("LiveVideoManager — existing stream", () => {
  beforeEach(() => m.fetchStreamForMatch.mockResolvedValue(stream()));

  it("shows the current configuration: status, visibility and a link to YouTube", async () => {
    renderManager();
    expect(await screen.findByText(/visible to viewers/i)).toBeInTheDocument();
    expect(screen.getByTestId("yt-live-badge")).toBeInTheDocument();
    expect(urlInput().value).toBe(`https://www.youtube.com/watch?v=${ID}`);
    const link = screen.getByRole("link", { name: /open on youtube/i });
    expect(link).toHaveAttribute("href", `https://www.youtube.com/watch?v=${ID}`);
  });

  it("Save is disabled until something changes", async () => {
    renderManager();
    const save = await screen.findByRole("button", { name: /save changes/i });
    expect(save).toBeDisabled();
    fireEvent.change(urlInput(), { target: { value: "https://youtu.be/abcdefghijk" } });
    expect(save).toBeEnabled();
  });

  it("disables public playback and sends the change with the loaded record for concurrency control", async () => {
    m.saveStream.mockResolvedValue(stream({ is_enabled: false }));
    renderManager();
    const toggle = await screen.findByRole("switch", { name: /show to viewers/i });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));
    await waitFor(() => expect(m.saveStream).toHaveBeenCalled());
    expect(m.saveStream.mock.calls[0][0]).toMatchObject({
      isEnabled: false,
      status: "live",
      existing: { id: "s1", updated_at: "2026-10-14T10:00:00+00:00" },
    });
    expect(await screen.findByText(/hidden from viewers/i)).toBeInTheDocument();
  });

  it("reloads the latest record when someone else changed it meanwhile", async () => {
    m.saveStream.mockRejectedValue(new StreamError("conflict"));
    renderManager();
    await screen.findByRole("button", { name: /save changes/i });
    fireEvent.change(urlInput(), { target: { value: "https://youtu.be/abcdefghijk" } });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith(expect.stringMatching(/someone else changed/i)));
    // initial load + reload after the conflict
    await waitFor(() => expect(m.fetchStreamForMatch.mock.calls.length).toBeGreaterThanOrEqual(2));
  });
});

describe("LiveVideoManager — removal", () => {
  beforeEach(() => m.fetchStreamForMatch.mockResolvedValue(stream()));

  it("requires confirmation and does nothing if cancelled", async () => {
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: /^remove$/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/match, its score and the event are not affected/i);
    expect(m.removeStream).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(m.removeStream).not.toHaveBeenCalled();
  });

  it("removes only after confirming, then resets to the empty form", async () => {
    m.removeStream.mockResolvedValue(undefined);
    const onChange = vi.fn();
    renderManager(onChange);
    fireEvent.click(await screen.findByRole("button", { name: /^remove$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /remove video/i }));
    await waitFor(() => expect(m.removeStream).toHaveBeenCalledWith("s1"));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(null));
    expect(await screen.findByRole("button", { name: /add live video/i })).toBeInTheDocument();
    expect(urlInput().value).toBe("");
  });
});

describe("LiveVideoManager — load failure", () => {
  it("shows a safe message and a retry button", async () => {
    m.fetchStreamForMatch.mockRejectedValueOnce(new StreamError("network"));
    renderManager();
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't reach the server/i);
    m.fetchStreamForMatch.mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("button", { name: /add live video/i })).toBeInTheDocument();
  });
});
