import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/loader.js";
import { BuzzwordsConfigSchema } from "../../src/schemas/config.js";

describe("config loader & schema", () => {
  it("applies sensible defaults for minimal configVersion 1", () => {
    const parsed = BuzzwordsConfigSchema.parse({ configVersion: 1 });
    expect(parsed.selection.maxChecklistItems).toBe(10);
    expect(parsed.selection.maxInjectedTokens).toBe(450);
    expect(parsed.review.approvalMode).toBe("mandatory");
    expect(parsed.harness.adapter).toBe("auto");
    expect(parsed.hooks.enabledEvents).toContain("UserPromptSubmit");
  });

  it("rejects unsupported configVersion", () => {
    expect(() => BuzzwordsConfigSchema.parse({ configVersion: 99 })).toThrow();
  });

  it("loads repository framework/buzzwords.config.yaml cleanly", () => {
    const cfg = loadConfig(path.resolve("buzzwords.config.yaml"));
    expect(cfg.configVersion).toBe(1);
    expect(cfg.resolvedPaths.sourcesDir).toMatch(/sources$/);
    expect(cfg.resolvedPaths.indexDir).toMatch(/index$/);
    expect(cfg.resolvedPaths.parkingDir).toContain("parking");
  });
});
