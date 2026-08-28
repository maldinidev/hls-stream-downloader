import { Parser } from "m3u8-parser";
import { classifyPlaylist } from "../detector/hls-detector.js";
import type { HlsStream, ParsedPlaylist } from "./types.js";

export class HlsPlaylistParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HlsPlaylistParseError";
  }
}

export function parsePlaylist(url: string, raw: string): ParsedPlaylist {
  const parser = new Parser();
  parser.push(raw);
  parser.end();
  const type = classifyPlaylist(url, raw);
  const streams = getManifestPlaylists(parser.manifest)
    .map(playlist => toHlsStream(url, playlist))
    .filter((stream): stream is HlsStream => stream !== undefined);

  if (type === "master" && streams.length === 0) {
    throw new HlsPlaylistParseError("The master playlist does not contain valid variants.");
  }

  return { url, type, streams, raw };
}

function getManifestPlaylists(manifest: unknown): ManifestPlaylist[] {
  if (!isRecord(manifest) || !Array.isArray(manifest.playlists)) {
    return [];
  }
  return manifest.playlists.filter(isManifestPlaylist);
}

function isManifestPlaylist(value: unknown): value is ManifestPlaylist {
  return isRecord(value) && typeof value.uri === "string";
}

function toHlsStream(baseUrl: string, playlist: ManifestPlaylist): HlsStream | undefined {
  try {
    const attributes = isRecord(playlist.attributes) ? playlist.attributes : {};
    const resolution = isRecord(attributes.RESOLUTION) ? attributes.RESOLUTION : undefined;
    return {
      url: new URL(playlist.uri, baseUrl).toString(),
      width: readNumber(resolution?.width),
      height: readNumber(resolution?.height),
      bandwidth: readNumber(attributes.BANDWIDTH),
      codecs: readString(attributes.CODECS),
      frameRate: readNumber(attributes["FRAME-RATE"])
    };
  } catch {
    return undefined;
  }
}

interface ManifestPlaylist {
  uri: string;
  attributes?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
