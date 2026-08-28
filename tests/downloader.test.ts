import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/downloader/ytdlp.js", async () => {
  const { writeFile: writeMockOutput } = await import("node:fs/promises");
  return {
    downloadWithYtdlp: vi.fn(async (options: { outputTemplate: string }) => {
      await writeMockOutput(options.outputTemplate.replace("%(ext)s", "mp4"), "video-data");
    })
  };
});

vi.mock("../src/downloader/ffmpeg.js", () => ({
  downloadWithFfmpeg: vi.fn()
}));

import { downloadVideo } from "../src/downloader/downloader.js";

const createdDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(createdDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

describe("downloadVideo", () => {
  it("publishes a unique MP4 and removes the temporary directory", async () => {
    const outputDir = await mkdtemp(join(tmpdir(), "hls-stream-downloader-test-"));
    createdDirectories.push(outputDir);

    const output = await downloadVideo({
      pageUrl: "https://example.com/",
      stream: { url: "https://example.com/master.m3u8" },
      outputDir,
      headers: {}
    });

    expect(output).toMatch(/video-\d{14}-[a-f0-9]{8}\.mp4$/);
    await expect(readFile(output, "utf8")).resolves.toBe("video-data");
    expect((await readdir(outputDir)).some(entry => entry.startsWith(".hls-stream-downloader-"))).toBe(false);
  });
});
