import { describe, expect, it } from "vitest";
import { runProcess } from "../src/utils/process.js";

describe("runProcess", () => {
  it("redacta secretos de la salida de herramientas externas", async () => {
    const secret = "very-secret-cookie-value";
    const script = `process.stderr.write('Cookie: ${secret}\\nhttps://example.com/a.m3u8?token=${secret}\\n'); process.exit(2);`;

    await expect(runProcess({ command: process.execPath, args: ["-e", script] })).rejects.toSatisfy(error => {
      expect(error).toBeInstanceOf(Error);
      const message = error instanceof Error ? error.message : "";
      expect(message).toContain("REDACTED");
      expect(message).not.toContain(secret);
      return true;
    });
  });
});
