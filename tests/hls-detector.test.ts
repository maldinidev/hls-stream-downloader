import { describe, expect, it } from "vitest";
import { isHlsContentType, isHlsUrl } from "../src/detector/hls-detector.js";

describe("HLS URL detection", () => {
  it("accepts an m3u8 extension in the path and preserves query parameters", () => {
    expect(isHlsUrl("https://example.com/master.m3u8?token=abc")).toBe(true);
  });

  it("does not confuse a page containing m3u8 in its query string", () => {
    expect(isHlsUrl("https://example.com/watch?source=master.m3u8")).toBe(false);
  });

  it("recognizes common HLS content types", () => {
    expect(isHlsContentType("application/mpegurl; charset=utf-8")).toBe(true);
  });
});
