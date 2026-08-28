import { runProcess, ToolNotFoundError } from "../utils/process.js";
import type { DownloadOptions } from "./downloader.js";

export interface YtdlpOptions extends DownloadOptions {
  outputTemplate: string;
}

export async function downloadWithYtdlp(options: YtdlpOptions): Promise<void> {
  const args = [
    options.stream.url,
    "--referer", options.pageUrl,
    "--no-playlist",
    "--no-part",
    "--merge-output-format", "mp4",
    "--remux-video", "mp4",
    "-o", options.outputTemplate
  ];

  for (const [key, value] of Object.entries(options.headers)) {
    if (key.toLowerCase() === "referer") {
      continue;
    }
    args.push("--add-header", `${headerName(key)}:${value}`);
  }

  try {
    await runProcess({
      command: "yt-dlp",
      args,
      signal: options.signal,
      onStdout: chunk => options.onProgress?.(chunk),
      onStderr: chunk => options.onProgress?.(chunk)
    });
  } catch (error) {
    if (error instanceof ToolNotFoundError) {
      throw new Error("yt-dlp is not installed. Install it or ensure it is available in PATH.");
    }
    throw error;
  }
}

function headerName(key: string): string {
  return key.split("-").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join("-");
}
