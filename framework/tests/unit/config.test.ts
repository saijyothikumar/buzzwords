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
    expect(parsed.hooks.enabledEvents).not.toContain("PreToolUse");
    expect(parsed.paths.projectSourcesDir).toBe(".buzzwords/sources");
  });

  it("rejects unsupported configVersion", () => {
    expect(() => BuzzwordsConfigSchema.parse({ configVersion: 99 })).toThrow();
  });

  it("loads ../plugin/buzzwords.config.yaml with all local paths inside plugin/", () => {
    const pluginRoot = path.resolve("../plugin");
    const cfg = loadConfig(path.join(pluginRoot, "buzzwords.config.yaml"));
    expect(cfg.configVersion).toBe(1);
    expect(cfg.resolvedPaths.sourcesDir.startsWith(pluginRoot)).toBe(true);
    expect(cfg.resolvedPaths.indexDir.startsWith(pluginRoot)).toBe(true);
    expect(cfg.resolvedPaths.stateDir.startsWith(pluginRoot)).toBe(true);
    expect(cfg.resolvedPaths.parkingDir).toContain("parking");
  });
});
