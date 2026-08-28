import { describe, expect, it } from "vitest";
import { parsePlaylist } from "../src/hls/parser.js";

describe("parsePlaylist", () => {
  it("extracts resolution and bandwidth from EXT-X-STREAM-INF", () => {
    const playlist = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=6500000,RESOLUTION=1920x1080
1080/index.m3u8`;

    const parsed = parsePlaylist("https://example.com/master.m3u8", playlist);

    expect(parsed.streams[0]).toMatchObject({
      url: "https://example.com/1080/index.m3u8",
      width: 1920,
      height: 1080,
      bandwidth: 6500000
    });
  });
});
