import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { parseArgs, resolveCliConfig, shouldEvalFail } from "../../src/cli.js";
import { evaluateSuite } from "../../src/eval/runner.js";
import { compileGraph } from "../../src/graph/compiler.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";
import { ProbeSuiteSchema } from "../../src/schemas/hooks.js";

describe("CLI parseArgs & unified eval runner", () => {
  it("does not swallow positional args after boolean flags", () => {
    const parsed = parseArgs(["match", "--json", "add", "button"]);
    expect(parsed.command).toBe("match");
    expect(parsed.flags.json).toBe(true);
    expect(parsed.positionals).toEqual(["add", "button"]);
  });

  it("evaluates suite separating lexical vs semantic and measuring noise & niche leaks", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-eval-u-"));
    try {
      const { graph } = compileGraph({
        sourcesDir: path.resolve("tests/fixtures/sources"),
        indexDir: path.join(tmp, "index"),
      });
      const suite = ProbeSuiteSchema.parse(
        parseYaml(fs.readFileSync(path.resolve("tests/fixtures/eval/retrieval-eval.yaml"), "utf8")),
      );
      const report = evaluateSuite(graph, suite);
      expect(report.lexical.total).toBe(17);
      expect(report.semantic.total).toBe(3);
      expect(report.semantic.notRun).toBe(3);
      expect(report.expectedRecall.total).toBe(17);
      expect(report.noise.totalReturned).toBeGreaterThan(0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("applies runtime paths for explicit --config and respects host data env vars", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-cli-cfg-"));
    try {
      const proj = path.join(tmp, "proj");
      fs.mkdirSync(path.join(proj, ".git"), { recursive: true });
      const baseCfg: ResolvedBuzzwordsConfig = {
        ...BuzzwordsConfigSchema.parse({ configVersion: 1 }),
        configPath: path.join(tmp, "custom.yaml"),
        baseDir: tmp,
        resolvedPaths: {
          sourcesDir: path.join(tmp, "sources"),
          indexDir: path.join(tmp, "custom-index"),
          stateDir: path.join(tmp, "custom-state"),
          parkingDir: path.join(tmp, "custom-state", "parking"),
          telemetryFile: path.join(tmp, "custom-state", "telemetry.jsonl"),
        },
      };

      // Explicit --config without data env still resolves projectScope & packSourcesDirs while keeping config index/state
      const isolated = resolveCliConfig(baseCfg, {
        configPath: baseCfg.configPath,
        isBundled: true,
        projectDir: proj,
        env: {},
      });
      expect(isolated.projectScope?.mode).toBe("git-worktree");
      expect(isolated.resolvedPaths.packSourcesDirs).toEqual([]);
      expect(isolated.resolvedPaths.indexDir).toContain("custom-index");

      // Explicit --config with PLUGIN_DATA routes runtime paths into host data dir
      const hostData = path.join(tmp, "host-data");
      const withPluginData = resolveCliConfig(baseCfg, {
        configPath: baseCfg.configPath,
        isBundled: false,
        projectDir: proj,
        env: { PLUGIN_DATA: hostData },
      });
      expect(withPluginData.resolvedPaths.stateDir.startsWith(hostData)).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("fails eval and probe on failed cases, and fails eval --semantic when cases are not_run", () => {
    expect(shouldEvalFail({ all: { total: 5, passed: 5, notRun: 0 } }, { command: "eval", runSemantic: false })).toBe(false);
    expect(shouldEvalFail({ all: { total: 5, passed: 4, notRun: 0 } }, { command: "eval", runSemantic: false })).toBe(true);
    expect(shouldEvalFail({ all: { total: 5, passed: 3, notRun: 2 } }, { command: "eval", runSemantic: false })).toBe(false);
    expect(shouldEvalFail({ all: { total: 5, passed: 3, notRun: 2 } }, { command: "eval", runSemantic: true })).toBe(true);
    expect(shouldEvalFail({ all: { total: 5, passed: 4, notRun: 1 } }, { command: "probe", runSemantic: false })).toBe(false);
    expect(shouldEvalFail({ all: { total: 5, passed: 3, notRun: 1 } }, { command: "probe", runSemantic: false })).toBe(true);
  });
});
