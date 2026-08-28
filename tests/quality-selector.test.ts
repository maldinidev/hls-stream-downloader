import { describe, expect, it } from "vitest";
import { selectQuality } from "../src/hls/quality-selector.js";
import { parseQuality } from "../src/hls/quality-selector.js";
import type { HlsStream } from "../src/hls/types.js";

const streams: HlsStream[] = [2160, 1080, 720, 480].map(height => ({
  url: `https://example.com/${height}.m3u8`,
  height,
  width: Math.round(height * 16 / 9)
}));

describe("selectQuality", () => {
  it("selects best", () => {
    expect(selectQuality(streams, "best").stream.height).toBe(2160);
  });

  it("selects an exact quality", () => {
    expect(selectQuality(streams, 1080).stream.height).toBe(1080);
  });

  it("selects the next lower quality", () => {
    expect(selectQuality(streams, 900).stream.height).toBe(720);
  });

  it("rejects a quality containing non-numeric characters", () => {
    expect(() => parseQuality("1080p")).toThrow("Invalid quality");
  });
});
