import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { evaluateSuite } from "../dist/eval/runner.js";
import { compileGraph } from "../dist/graph/compiler.js";
import { ProbeSuiteSchema } from "../dist/schemas/hooks.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-eval-fix-"));
try {
  const { graph } = compileGraph({
    sourcesDir: path.resolve("tests/fixtures/sources"),
    indexDir: path.join(tmp, "index"),
  });
  const suite = ProbeSuiteSchema.parse(
    parseYaml(fs.readFileSync(path.resolve("tests/fixtures/eval/retrieval-eval.yaml"), "utf8")),
  );
  const report = evaluateSuite(graph, suite);
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--save")) {
    const outPath = path.resolve("eval/baselines/fixtures.json");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
