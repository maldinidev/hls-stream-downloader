import { describe, expect, it } from "vitest";
import { deduplicateStreams } from "../src/detector/hls-detector.js";
import type { CapturedStream } from "../src/hls/types.js";

describe("deduplicateStreams", () => {
  it("keeps one entry per URL", () => {
    const stream: CapturedStream = { url: "https://example.com/master.m3u8", type: "master", method: "GET", headers: {} };
    expect(deduplicateStreams([stream, stream])).toHaveLength(1);
  });
});
