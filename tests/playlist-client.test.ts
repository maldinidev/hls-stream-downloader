import { describe, expect, it } from "vitest";
import { fetchPlaylist, InvalidPlaylistError, PlaylistExpiredError, PlaylistFetchError } from "../src/hls/playlist-client.js";

const hlsBody = "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-ENDLIST\n";

describe("fetchPlaylist", () => {
  it("retries transient HTTP errors", async () => {
    let calls = 0;
    const result = await fetchPlaylist("https://example.com/master.m3u8", {
      headers: {},
      timeoutMs: 100,
      retries: 2,
      retryDelayMs: 0,
      fetchImplementation: async () => {
        calls += 1;
        return calls === 1 ? new Response("", { status: 503 }) : new Response(hlsBody, { status: 200 });
      }
    });

    expect(result).toBe(hlsBody);
    expect(calls).toBe(2);
  });

  it("does not retry an expired playlist", async () => {
    let calls = 0;
    await expect(fetchPlaylist("https://example.com/master.m3u8", {
      headers: {},
      timeoutMs: 100,
      retries: 2,
      retryDelayMs: 0,
      fetchImplementation: async () => {
        calls += 1;
        return new Response("", { status: 403 });
      }
    })).rejects.toBeInstanceOf(PlaylistExpiredError);
    expect(calls).toBe(1);
  });

  it("rejects responses that are not HLS playlists", async () => {
    await expect(fetchPlaylist("https://example.com/master.m3u8", {
      headers: {},
      timeoutMs: 100,
      retries: 0,
      fetchImplementation: async () => new Response("<html>not a playlist</html>", { status: 200 })
    })).rejects.toBeInstanceOf(InvalidPlaylistError);
  });

  it("limits the wait for unresponsive connections", async () => {
    await expect(fetchPlaylist("https://example.com/master.m3u8", {
      headers: {},
      timeoutMs: 5,
      retries: 0,
      fetchImplementation: async (_url, init) => new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      })
    })).rejects.toBeInstanceOf(PlaylistFetchError);
  });
});
