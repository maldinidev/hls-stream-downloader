export interface DrmDetectionResult {
  protected: boolean;
  reasons: string[];
  usesStandardHlsEncryption: boolean;
}

const drmPatterns = ["Widevine", "FairPlay", "PlayReady", "com.widevine", "com.apple.streamingkeydelivery", "com.microsoft.playready"];

export function detectDrm(playlist: string): DrmDetectionResult {
  const reasons: string[] = [];
  let usesStandardHlsEncryption = false;
  const keyLines = playlist.split(/\r?\n/).filter(line => /^#EXT-X-(?:SESSION-)?KEY:/i.test(line));

  for (const line of keyLines) {
    const method = readAttribute(line, "METHOD")?.toUpperCase();
    const keyFormat = readAttribute(line, "KEYFORMAT")?.toLowerCase();

    if (method === "AES-128" && (!keyFormat || keyFormat === "identity")) {
      usesStandardHlsEncryption = true;
      continue;
    }
    if (method === "NONE") {
      continue;
    }
    if (method?.startsWith("SAMPLE-AES")) {
      reasons.push("EXT-X-KEY con SAMPLE-AES");
      continue;
    }
    if (keyFormat && keyFormat !== "identity") {
      reasons.push(`KEYFORMAT=${keyFormat}`);
      continue;
    }
    if (method) {
      reasons.push(`Unsupported HLS encryption method: ${method}`);
    }
  }

  for (const pattern of drmPatterns) {
    if (playlist.toLowerCase().includes(pattern.toLowerCase())) {
      reasons.push(pattern);
    }
  }

  return { protected: reasons.length > 0, reasons: Array.from(new Set(reasons)), usesStandardHlsEncryption };
}

function readAttribute(line: string, name: string): string | undefined {
  const match = line.match(new RegExp(`${name}=((?:"[^"]*")|[^,]+)`, "i"));
  return match?.[1]?.replace(/^"|"$/g, "");
}
