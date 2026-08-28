import { mkdtemp, mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { HlsStream } from "../hls/types.js";
import { downloadWithFfmpeg } from "./ffmpeg.js";
import { downloadWithYtdlp } from "./ytdlp.js";
import { isOperationCancelled, throwIfAborted } from "../utils/cancellation.js";
import { redactText } from "../utils/logger.js";

export interface DownloadOptions {
  pageUrl: string;
  stream: HlsStream;
  outputDir: string;
  headers: Record<string, string>;
  signal?: AbortSignal;
  onProgress?: (progress: string) => void;
}

export async function downloadVideo(options: DownloadOptions): Promise<string> {
  const outputDir = resolve(options.outputDir);
  await mkdir(outputDir, { recursive: true });
  const id = createDownloadId();
  const workDir = await mkdtemp(join(outputDir, ".hls-stream-downloader-"));
  const outputTemplate = join(workDir, "video.%(ext)s");
  const temporaryOutput = join(workDir, "video.mp4");
  const finalOutput = join(outputDir, `video-${id}.mp4`);

  try {
    let ytdlpError: unknown;
    try {
      await downloadWithYtdlp({ ...options, outputTemplate });
      return await publishCompletedVideo(await findCompletedMp4(workDir), finalOutput);
    } catch (error) {
      if (isOperationCancelled(error)) {
        throw error;
      }
      ytdlpError = error;
    }

    throwIfAborted(options.signal);
    try {
      await downloadWithFfmpeg({ ...options, outputFile: temporaryOutput });
      return await publishCompletedVideo(temporaryOutput, finalOutput);
    } catch (ffmpegError) {
      if (isOperationCancelled(ffmpegError)) {
        throw ffmpegError;
      }
      throw new Error(formatDownloaderErrors(ytdlpError, ffmpegError));
    }
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function createDownloadId(): string {
  const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `${timestamp}-${randomUUID().slice(0, 8)}`;
}

async function findCompletedMp4(directory: string): Promise<string> {
  const entries = await readdir(directory, { withFileTypes: true });
  const output = entries.find(entry => entry.isFile() && entry.name.toLowerCase().endsWith(".mp4"));
  if (!output) {
    throw new Error("yt-dlp completed without producing an MP4 file.");
  }
  return join(directory, output.name);
}

async function publishCompletedVideo(temporaryOutput: string, finalOutput: string): Promise<string> {
  const details = await stat(temporaryOutput);
  if (!details.isFile() || details.size === 0) {
    throw new Error("Download completed without producing a valid MP4 file.");
  }
  await rename(temporaryOutput, finalOutput);
  return finalOutput;
}

function formatDownloaderErrors(ytdlpError: unknown, ffmpegError: unknown): string {
  return [
    "Unable to download or remux the stream.",
    `yt-dlp: ${errorMessage(ytdlpError)}`,
    `ffmpeg: ${errorMessage(ffmpegError)}`
  ].join("\n");
}

function errorMessage(error: unknown): string {
  return redactText(error instanceof Error ? error.message : "Unknown error.");
}
