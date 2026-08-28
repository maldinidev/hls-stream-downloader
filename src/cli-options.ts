import { parseQuality } from "./hls/quality-selector.js";
import type { Quality } from "./hls/types.js";

export interface CliOptions {
  url: string;
  output: string;
  quality: Quality;
  browser: boolean;
  timeout: number;
  playlistTimeout: number;
  retries: number;
}

export function parseCliOptions(argv: string[]): CliOptions {
  const positional: string[] = [];
  const result: Omit<CliOptions, "url"> = {
    output: "./downloads",
    quality: "best",
    browser: false,
    timeout: 30_000,
    playlistTimeout: 15_000,
    retries: 2
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    if (arg === "--") {
      positional.push(...argv.slice(index + 1));
      break;
    }
    if (arg === "--browser") {
      result.browser = true;
      continue;
    }
    if (arg === "--output" || arg === "--quality" || arg === "--timeout" || arg === "--playlist-timeout" || arg === "--retries") {
      const value = argv[index + 1];
      if (!value) {
        throw new Error(`Missing value for ${arg}.`);
      }
      index += 1;
      if (arg === "--output") {
        result.output = value;
      } else if (arg === "--quality") {
        result.quality = parseQuality(value);
      } else if (arg === "--timeout") {
        result.timeout = parsePositiveInteger(value, "Timeout");
      } else if (arg === "--playlist-timeout") {
        result.playlistTimeout = parsePositiveInteger(value, "Playlist timeout");
      } else {
        result.retries = parseNonNegativeInteger(value, "Retry count");
      }
      continue;
    }
    if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    }
    positional.push(arg);
  }

  if (positional.length !== 1) {
    throw new Error("Usage: npm run video -- \"URL\" [--output ./downloads] [--quality best|1080] [--browser] [--timeout 30000] [--playlist-timeout 15000] [--retries 2]");
  }

  const url = positional[0]!;
  try {
    new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${url}`);
  }

  return { url, ...result };
}

function parsePositiveInteger(value: string, label: string): number {
  const parsed = parseNonNegativeInteger(value, label);
  if (parsed === 0) {
    throw new Error(`${label} must be greater than zero: ${value}`);
  }
  return parsed;
}

function parseNonNegativeInteger(value: string, label: string): number {
  if (!/^\d+$/.test(value)) {
    throw new Error(`Invalid ${label.toLowerCase()}: ${value}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`Invalid ${label.toLowerCase()}: ${value}`);
  }
  return parsed;
}
