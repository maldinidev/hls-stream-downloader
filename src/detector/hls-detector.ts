import type { CapturedStream, CapturedStreamType } from "../hls/types.js";

const hlsContentTypes = [
  "application/vnd.apple.mpegurl",
  "application/x-mpegurl",
  "application/mpegurl",
  "application/mpeg-url",
  "audio/mpegurl",
  "audio/x-mpegurl"
];

export function isHlsUrl(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith(".m3u8");
  } catch {
    return false;
  }
}

export function isHlsContentType(contentType: string | undefined): boolean {
  if (!contentType) {
    return false;
  }
  const normalized = contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  return hlsContentTypes.includes(normalized);
}

export function classifyPlaylist(url: string, body?: string, contentType?: string): CapturedStreamType {
  const lowerUrl = url.toLowerCase();
  const lowerBody = body?.toLowerCase() ?? "";
  const lowerContentType = contentType?.toLowerCase() ?? "";

  if (lowerBody.includes("#ext-x-stream-inf")) {
    return "master";
  }
  if (/#ext-x-media\s*:\s*type=subtitles/i.test(lowerBody) || lowerUrl.includes("subtitle") || lowerUrl.includes("subtitles")) {
    return "subtitle";
  }
  if (lowerContentType.includes("audio") || lowerUrl.includes("audio")) {
    return "audio";
  }
  if (lowerBody.includes("#extinf") || lowerBody.includes("#ext-x-targetduration")) {
    return "video";
  }
  return "unknown";
}

export function deduplicateStreams(streams: CapturedStream[]): CapturedStream[] {
  const seen = new Set<string>();
  const result: CapturedStream[] = [];
  for (const stream of streams) {
    if (seen.has(stream.url)) {
      continue;
    }
    seen.add(stream.url);
    result.push(stream);
  }
  return result;
}

export function prioritizeStreams(streams: CapturedStream[]): CapturedStream[] {
  const priority: Record<CapturedStreamType, number> = { master: 0, video: 1, unknown: 2, audio: 3, subtitle: 4 };
  return [...streams].sort((a, b) => priority[a.type] - priority[b.type]);
}
