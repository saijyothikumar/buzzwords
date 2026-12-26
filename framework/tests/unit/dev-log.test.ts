import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { devLog } from "../../src/telemetry/dev-log.js";

describe("minimal traceable dev logger", () => {
  it("skips info without BUZZWORDS_DEBUG, logs warn/error, redacts secret keys, and trims size", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-devlog-"));
    const logFile = path.join(tmp, "logs", "dev.jsonl");
    try {
      devLog("info", "packs.manager", "noop", "skipped info", undefined, { logFile, env: {} });
      expect(fs.existsSync(logFile)).toBe(false);

      devLog(
        "error",
        "packs.manager",
        "remove",
        "invalid pack id",
        { code: "INVALID_PACK_ID", ctx: { packId: "..", apiKey: "secret-123", token: "tok-999" } },
        { logFile, env: {} },
      );
      const lines = fs.readFileSync(logFile, "utf8").trim().split("\n");
      expect(lines).toHaveLength(1);
      const parsed = JSON.parse(lines[0]!) as Record<string, unknown>;
      expect(parsed.src).toBe("packs.manager");
      expect(parsed.op).toBe("remove");
      expect(parsed.code).toBe("INVALID_PACK_ID");
      expect((parsed.ctx as Record<string, unknown>).apiKey).toBe("[redacted]");
      expect((parsed.ctx as Record<string, unknown>).token).toBe("[redacted]");
      expect((parsed.ctx as Record<string, unknown>).packId).toBe("..");

      for (let i = 0; i < 20; i++) {
        devLog("info", "test", "fill", "x".repeat(120), undefined, {
          logFile,
          maxBytes: 1024,
          env: { BUZZWORDS_DEBUG: "1" },
        });
      }
      expect(fs.statSync(logFile).size).toBeLessThanOrEqual(1024);

      // BUZZWORDS_DEBUG=0/false disables info logs
      const quietFile = path.join(tmp, "logs", "quiet.jsonl");
      devLog("info", "test", "q", "should skip", undefined, { logFile: quietFile, env: { BUZZWORDS_DEBUG: "0" } });
      devLog("info", "test", "q", "should skip", undefined, { logFile: quietFile, env: { BUZZWORDS_DEBUG: "false" } });
      expect(fs.existsSync(quietFile)).toBe(false);

      // Cyclic ctx and secret values in msg/non-secret ctx keys never crash or leak
      const cyc: Record<string, unknown> = { note: "token value hf_" + "1234567890abcdefghij1234" };
      cyc.self = cyc;
      devLog(
        "error",
        "test",
        "cyc",
        "Failed with Bearer " + "supersecrettoken12345",
        { ctx: cyc },
        { logFile: quietFile, env: {} },
      );
      const qLine = fs.readFileSync(quietFile, "utf8").trim();
      expect(qLine).toContain("[redacted]");
      expect(qLine).toContain("[circular]");
      expect(qLine).not.toContain("supersecrettoken12345");
      expect(qLine).not.toContain("1234567890abcdefghij1234");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
