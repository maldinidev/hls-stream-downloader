import type { HlsStream, Quality } from "./types.js";

export interface QualitySelection {
  stream: HlsStream;
  exact: boolean;
  requested: Quality;
}

export function parseQuality(value: string | undefined): Quality {
  if (!value || value === "best") {
    return "best";
  }
  if (value === "worst") {
    return "worst";
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(`Invalid quality: ${value}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid quality: ${value}`);
  }
  return parsed;
}

export function selectQuality(streams: HlsStream[], quality: Quality): QualitySelection {
  if (streams.length === 0) {
    throw new Error("No HLS variants are available for selection.");
  }

  const sorted = [...streams].sort((a, b) => score(b) - score(a));
  if (quality === "best") {
    return { stream: sorted[0]!, exact: true, requested: quality };
  }
  if (quality === "worst") {
    return { stream: sorted[sorted.length - 1]!, exact: true, requested: quality };
  }

  const exact = sorted.find(stream => stream.height === quality);
  if (exact) {
    return { stream: exact, exact: true, requested: quality };
  }

  const lower = sorted.find(stream => (stream.height ?? 0) < quality);
  return { stream: lower ?? sorted[sorted.length - 1]!, exact: false, requested: quality };
}

function score(stream: HlsStream): number {
  return (stream.height ?? 0) * 10_000_000 + (stream.bandwidth ?? 0);
}
