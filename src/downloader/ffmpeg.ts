import { runProcess, ToolNotFoundError } from "../utils/process.js";
import type { DownloadOptions } from "./downloader.js";

export interface FfmpegOptions extends DownloadOptions {
  outputFile: string;
}

export async function downloadWithFfmpeg(options: FfmpegOptions): Promise<void> {
  const headers = buildHeaderString({ referer: options.pageUrl, ...options.headers });
  const args = ["-y", "-nostdin", "-headers", headers, "-i", options.stream.url, "-c", "copy", options.outputFile];

  try {
    await runProcess({
      command: "ffmpeg",
      args,
      signal: options.signal,
      onStdout: chunk => options.onProgress?.(chunk),
      onStderr: chunk => options.onProgress?.(chunk)
    });
  } catch (error) {
    if (error instanceof ToolNotFoundError) {
      throw new Error("ffmpeg is not installed. Install it or ensure it is available in PATH.");
    }
    throw error;
  }
}

function buildHeaderString(headers: Record<string, string>): string {
  return Object.entries(headers)
    .map(([key, value]) => `${headerName(key)}: ${value}`)
    .join("\r\n") + "\r\n";
}

function headerName(key: string): string {
  return key.split("-").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join("-");
}
