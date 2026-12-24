import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../../src/cli.js";
import { evaluateSuite } from "../../src/eval/runner.js";
import { compileGraph } from "../../src/graph/compiler.js";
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
});
