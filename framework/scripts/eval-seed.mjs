import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { evaluateSuite } from "../dist/eval/runner.js";
import { compileGraph } from "../dist/graph/compiler.js";
import { ProbeSuiteSchema } from "../dist/schemas/hooks.js";

const frameworkDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-seed-eval-"));
try {
  const { graph } = compileGraph({
    sourcesDir: path.join(frameworkDir, "tests/fixtures/eval/seed-corpus"),
    indexDir: path.join(tmp, "index"),
  });
  console.log("=== STATS ===", JSON.stringify(graph.meta.stats));
  const errs = graph.diagnostics.filter((d) => d.severity === "error");
  const warns = graph.diagnostics.filter((d) => d.severity === "warning");
  console.log("=== DIAGNOSTICS ===", `errors=${errs.length} warnings=${warns.length}`);
  for (const d of [...errs, ...warns]) {
    console.log(`  [${d.severity}] ${d.code}: ${d.message}`);
  }

  const minScoreArg = process.argv.find((a) => a.startsWith("--min-score="));
  const minScore = minScoreArg ? Number(minScoreArg.split("=")[1]) : 1;

  for (const suiteFile of ["seed-dev.yaml", "seed-heldout.yaml"]) {
    const suite = ProbeSuiteSchema.parse(
      parseYaml(fs.readFileSync(path.join(frameworkDir, "tests/fixtures/eval", suiteFile), "utf8")),
    );
    const report = evaluateSuite(graph, suite, { minScore, maxItems: 6, format: { maxItems: 6, maxTokens: 1200 } });
    console.log(`\n=== ${suite.name} (minScore=${minScore}) ===`);
    console.log(JSON.stringify({
      mode: report.mode,
      all: report.all,
      lexical: report.lexical,
      semantic: report.semantic,
      expectedRecall: report.expectedRecall,
      emittedCoverage: report.emittedCoverage,
      noise: report.noise,
      nicheLeaks: report.nicheLeaks,
      missingDependencies: report.missingDependencies,
      dormancyAccuracy: report.dormancyAccuracy,
    }, null, 2));
    for (const c of report.cases) {
      if (c.status === "failed") {
        console.log(`  FAIL ${c.id}: got=[${c.gotUids.join(",")}] failures=[${c.failures.join(",")}]`);
      } else if (c.status === "not_run") {
        console.log(`  NOT_RUN ${c.id} (${c.requires})`);
      }
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
