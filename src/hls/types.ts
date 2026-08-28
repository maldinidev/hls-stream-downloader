export type CapturedStreamType = "master" | "video" | "audio" | "subtitle" | "unknown";

export interface HlsStream {
  url: string;
  width?: number;
  height?: number;
  bandwidth?: number;
  codecs?: string;
  frameRate?: number;
}

export interface CapturedStream {
  url: string;
  type: CapturedStreamType;
  method: string;
  headers: Record<string, string>;
  referer?: string;
  userAgent?: string;
  contentType?: string;
}

export interface ParsedPlaylist {
  url: string;
  type: CapturedStreamType;
  streams: HlsStream[];
  raw: string;
}

export type Quality = "best" | "worst" | number;
