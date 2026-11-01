import { describe, expect, it } from "vitest";
import {
  buildEmbedUrl,
  isParseFail,
  isParseOk,
  isStreamStatus,
  isValidVideoId,
  parseYouTubeUrl,
} from "./youtube";

const ID = "dQw4w9WgXcQ";
const CANON = `https://www.youtube.com/watch?v=${ID}`;

function ok(input: string) {
  const r = parseYouTubeUrl(input);
  expect(isParseOk(r), `expected ${input} to be accepted`).toBe(true);
  if (!isParseOk(r)) throw new Error("unreachable");
  return r;
}
function code(input: string) {
  const r = parseYouTubeUrl(input);
  expect(isParseFail(r), `expected ${input} to be rejected`).toBe(true);
  if (!isParseFail(r)) throw new Error("unreachable");
  return r.code;
}

describe("parseYouTubeUrl — accepted formats", () => {
  it("standard watch URL", () => {
    const r = ok(`https://www.youtube.com/watch?v=${ID}`);
    expect(r.videoId).toBe(ID);
    expect(r.normalizedUrl).toBe(CANON);
    expect(r.embedUrl).toBe(`https://www.youtube.com/embed/${ID}?rel=0&playsinline=1`);
  });

  it("short youtu.be URL", () => {
    expect(ok(`https://youtu.be/${ID}`).videoId).toBe(ID);
  });

  it("youtube.com/live URL", () => {
    expect(ok(`https://www.youtube.com/live/${ID}`).videoId).toBe(ID);
  });

  it("embed URL (incl. nocookie)", () => {
    expect(ok(`https://www.youtube.com/embed/${ID}`).videoId).toBe(ID);
    expect(ok(`https://www.youtube-nocookie.com/embed/${ID}`).videoId).toBe(ID);
  });

  it("mobile, bare-domain, /v/ and /shorts/ variants", () => {
    expect(ok(`https://m.youtube.com/watch?v=${ID}`).videoId).toBe(ID);
    expect(ok(`https://youtube.com/watch?v=${ID}`).videoId).toBe(ID);
    expect(ok(`https://www.youtube.com/v/${ID}`).videoId).toBe(ID);
    expect(ok(`https://www.youtube.com/shorts/${ID}`).videoId).toBe(ID);
  });

  it("ignores extra params (timestamp, feature, si) and normalises to the canonical URL", () => {
    expect(ok(`https://www.youtube.com/watch?v=${ID}&t=42s&feature=share`).normalizedUrl).toBe(CANON);
    expect(ok(`https://youtu.be/${ID}?si=abc123&t=10`).normalizedUrl).toBe(CANON);
    expect(ok(`https://www.youtube.com/watch?list=PL123&v=${ID}`).videoId).toBe(ID);
  });

  it("accepts scheme-less and http pastes, trims whitespace, and is case-insensitive on host", () => {
    expect(ok(`youtu.be/${ID}`).videoId).toBe(ID);
    expect(ok(`www.youtube.com/watch?v=${ID}`).videoId).toBe(ID);
    expect(ok(`http://www.youtube.com/watch?v=${ID}`).videoId).toBe(ID);
    expect(ok(`  https://YOUTU.BE/${ID}  `).videoId).toBe(ID);
  });

  it("keeps ids with - and _ intact", () => {
    expect(ok("https://youtu.be/a-b_c-d_e-f").videoId).toBe("a-b_c-d_e-f");
  });
});

describe("parseYouTubeUrl — rejections", () => {
  it("empty input", () => {
    expect(code("")).toBe("empty");
    expect(code("   ")).toBe("empty");
  });

  it("garbage that isn't a URL", () => {
    expect(code("not a url")).toBe("html"); // contains whitespace → treated as markup/free text
    expect(code("hello")).toBe("unsupported_domain");
  });

  it("unsupported domains, including look-alikes", () => {
    expect(code(`https://vimeo.com/watch?v=${ID}`)).toBe("unsupported_domain");
    expect(code(`https://evil-youtube.com/watch?v=${ID}`)).toBe("unsupported_domain");
    expect(code(`https://youtube.com.evil.io/watch?v=${ID}`)).toBe("unsupported_domain");
    expect(code(`https://notyoutu.be/${ID}`)).toBe("unsupported_domain");
    expect(code(`https://youtube.com@evil.io/watch?v=${ID}`)).toBe("invalid_url");
  });

  it("URLs carrying credentials or odd ports", () => {
    expect(code(`https://user:pass@www.youtube.com/watch?v=${ID}`)).toBe("invalid_url");
    expect(code(`https://www.youtube.com:8443/watch?v=${ID}`)).toBe("invalid_url");
  });

  it("non-http(s) schemes", () => {
    expect(code(`javascript:alert(1)//youtube.com/watch?v=${ID}`)).toBe("unsupported_protocol");
    expect(code(`data:text/html,youtube.com/watch?v=${ID}`)).toBe("unsupported_protocol");
    expect(code(`ftp://www.youtube.com/watch?v=${ID}`)).toBe("unsupported_protocol");
  });

  it("missing video id", () => {
    expect(code("https://www.youtube.com/watch")).toBe("missing_video_id");
    expect(code("https://www.youtube.com/watch?v=")).toBe("missing_video_id");
    expect(code("https://youtu.be/")).toBe("missing_video_id");
    expect(code("https://www.youtube.com/live/")).toBe("missing_video_id");
  });

  it("malformed video ids (wrong length / characters / injection attempts)", () => {
    expect(code("https://www.youtube.com/watch?v=short")).toBe("malformed_video_id");
    expect(code(`https://www.youtube.com/watch?v=${ID}extra`)).toBe("malformed_video_id");
    expect(code("https://youtu.be/abc$%^&*()_")).toBe("malformed_video_id");
    expect(code("https://www.youtube.com/watch?v=../../etc/passwd")).toBe("malformed_video_id");
    expect(code("https://www.youtube.com/embed/dQw4w9WgXc!")).toBe("malformed_video_id");
  });

  it("channel, playlist and other non-video pages", () => {
    expect(code("https://www.youtube.com/@somechannel/live")).toBe("unsupported_path");
    expect(code("https://www.youtube.com/channel/UC1234567890abcdefghij")).toBe("unsupported_path");
    expect(code("https://www.youtube.com/playlist?list=PL1234567890")).toBe("unsupported_path");
    expect(code("https://www.youtube.com/")).toBe("unsupported_path");
  });

  it("arbitrary iframe / HTML is rejected, not sanitised", () => {
    expect(code(`<iframe src="https://www.youtube.com/embed/${ID}"></iframe>`)).toBe("html");
    expect(code(`<script>alert(1)</script>`)).toBe("html");
    expect(code(`https://www.youtube.com/watch?v=${ID}"><script>alert(1)</script>`)).toBe("html");
    expect(code(`https://www.youtube.com/watch?v=${ID}'onload='x`)).toBe("html");
    expect(code(`https://www.youtube.com/watch?v=${ID}\nhttps://evil.io`)).toBe("html");
  });

  it("always returns a human-readable message for failures", () => {
    const r = parseYouTubeUrl("https://vimeo.com/123");
    expect(isParseFail(r) && r.message.length > 10).toBe(true);
  });
});

describe("helpers", () => {
  it("isValidVideoId", () => {
    expect(isValidVideoId(ID)).toBe(true);
    expect(isValidVideoId("short")).toBe(false);
    expect(isValidVideoId("dQw4w9WgXcQ ")).toBe(false);
    expect(isValidVideoId(undefined)).toBe(false);
    expect(isValidVideoId(12345678901 as unknown)).toBe(false);
  });

  it("buildEmbedUrl refuses invalid ids and never enables autoplay", () => {
    expect(() => buildEmbedUrl("nope")).toThrow();
    expect(buildEmbedUrl(ID)).not.toMatch(/autoplay/i);
    expect(buildEmbedUrl(ID).startsWith(`https://www.youtube.com/embed/${ID}`)).toBe(true);
  });

  it("isStreamStatus", () => {
    for (const s of ["scheduled", "live", "offline", "ended"]) expect(isStreamStatus(s)).toBe(true);
    expect(isStreamStatus("paused")).toBe(false);
    expect(isStreamStatus(null)).toBe(false);
  });
});
