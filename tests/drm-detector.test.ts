import { describe, expect, it } from "vitest";
import { detectDrm } from "../src/detector/drm-detector.js";

describe("detectDrm", () => {
  it("allows standard AES-128 HLS without a DRM KEYFORMAT", () => {
    const result = detectDrm("#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"key.bin\"");

    expect(result.protected).toBe(false);
    expect(result.usesStandardHlsEncryption).toBe(true);
  });

  it("detects SAMPLE-AES as unsupported protection", () => {
    const result = detectDrm("#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,KEYFORMAT=\"com.widevine\"");

    expect(result.protected).toBe(true);
    expect(result.reasons).toContain("EXT-X-KEY con SAMPLE-AES");
  });
});
