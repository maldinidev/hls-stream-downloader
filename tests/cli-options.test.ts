import { describe, expect, it } from "vitest";
import { parseCliOptions } from "../src/cli-options.js";

describe("parseCliOptions", () => {
  it("applies configurable network options", () => {
    expect(parseCliOptions([
      "https://example.com/master.m3u8",
      "--quality", "1080",
      "--playlist-timeout", "20000",
      "--retries", "3"
    ])).toMatchObject({ quality: 1080, playlistTimeout: 20_000, retries: 3 });
  });

  it("rejects partial quality and timeout values", () => {
    expect(() => parseCliOptions(["https://example.com", "--quality", "1080p"])).toThrow("Invalid quality");
    expect(() => parseCliOptions(["https://example.com", "--timeout", "30s"])).toThrow("Invalid timeout");
  });
});
