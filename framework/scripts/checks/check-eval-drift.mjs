import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { diffEvalReports, evaluateSuite, evaluateSuiteSemantic } from "../../dist/eval/runner.js";
import { compileGraph } from "../../dist/graph/compiler.js";
import { BuzzwordsConfigSchema } from "../../dist/schemas/config.js";
import { ProbeSuiteSchema } from "../../dist/schemas/hooks.js";

const frameworkDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const lockPath = path.join(frameworkDir, "eval/baselines/v0.5-m0-lock.json");

const LOCKED_SUITES = [
  { key: "fixtures", file: "tests/fixtures/eval/retrieval-eval.yaml", sources: "tests/fixtures/sources", lockHash: true },
  { key: "seedTuning", file: "tests/fixtures/eval/v5-seed-tuning.yaml", sources: "tests/fixtures/eval/seed-corpus", lockHash: true },
  { key: "seedHeldout", file: "tests/fixtures/eval/v5-seed-heldout.yaml", sources: "tests/fixtures/eval/seed-corpus", lockHash: true },
  { key: "mustAbstain", file: "tests/fixtures/eval/v5-must-abstain.yaml", sources: "tests/fixtures/eval/seed-corpus", lockHash: true },
];

const DEFAULT_THRESHOLDS = {
  maxRecallDropPp: 0.02,
  maxItems: 6,
  maxTokens: 450,
  minScore: 1,
};

function sha256File(filePath) {
  const normalized = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

function sha256Json(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

function codeUnitCompare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function hashDirFiles(dirPath, rootDir = dirPath, out = {}) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => codeUnitCompare(a.name, b.name));
  for (const entry of entries) {
    const abs = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      hashDirFiles(abs, rootDir, out);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, abs).replace(/\\/g, "/");
      out[rel] = sha256File(abs);
    }
  }
  return out;
}

function parseArg(prefix) {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

const initLock = process.argv.includes("--init-lock");
const rebaseline = process.argv.includes("--rebaseline");
const strictAbstain = process.argv.includes("--strict-abstain");
const legacyMode = process.argv.includes("--legacy");
const reason = parseArg("--reason=");
const minScoreArg = parseArg("--min-score=");
const minScore = minScoreArg !== null ? Number(minScoreArg) : DEFAULT_THRESHOLDS.minScore;

if (rebaseline && !reason) {
  console.error("[-] --rebaseline requires --reason=\"...\"");
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-drift-"));
const graphs = new Map();
const reports = {};
const fileHashes = {};
const corpusHashes = {};
const effectiveConfig = legacyMode
  ? { strategy: "legacy", minScore, maxItems: DEFAULT_THRESHOLDS.maxItems, maxTokens: DEFAULT_THRESHOLDS.maxTokens }
  : BuzzwordsConfigSchema.parse({
      configVersion: 1,
      selection: {
        strategy: "bm25f",
        minScore,
        maxChecklistItems: DEFAULT_THRESHOLDS.maxItems,
        maxInjectedTokens: DEFAULT_THRESHOLDS.maxTokens,
      },
      telemetry: { enabled: false },
      decision: { enabled: false },
    });
const configHash = sha256Json(effectiveConfig);

async function run() {
  for (const spec of LOCKED_SUITES) {
    const absSources = path.join(frameworkDir, spec.sources);
    if (!graphs.has(absSources)) {
      const idxDir = path.join(tmp, `idx-${graphs.size}`);
      graphs.set(absSources, compileGraph({ sourcesDir: absSources, indexDir: idxDir }).graph);
      corpusHashes[spec.sources] = sha256Json(hashDirFiles(absSources));
    }
    const graph = graphs.get(absSources);
    const absSuite = path.join(frameworkDir, spec.file);
    if (spec.lockHash) {
      fileHashes[spec.file] = sha256File(absSuite);
    }
    const suite = ProbeSuiteSchema.parse(parseYaml(fs.readFileSync(absSuite, "utf8")));
    let report;
    if (legacyMode) {
      report = evaluateSuite(graph, suite, {
        minScore,
        maxItems: DEFAULT_THRESHOLDS.maxItems,
        format: { maxItems: DEFAULT_THRESHOLDS.maxItems, maxTokens: DEFAULT_THRESHOLDS.maxTokens },
      });
    } else {
      report = await evaluateSuiteSemantic(graph, suite, {
        ...effectiveConfig,
        configPath: path.join(tmp, "buzzwords.config.yaml"),
        baseDir: tmp,
        resolvedPaths: {
          sourcesDir: absSources,
          indexDir: path.join(tmp, "idx-0"),
          stateDir: path.join(tmp, "state"),
          parkingDir: path.join(tmp, "state", "parking"),
          telemetryFile: path.join(tmp, "state", "telemetry.jsonl"),
        },
      });
    }
    reports[spec.key] = report;
  }

  // Always check accounting invariants regardless of lock mode
  const invariantErrors = [];
  for (const [key, r] of Object.entries(reports)) {
    const selRecall = r.selectedRecall ?? r.expectedRecall;
    if (r.emittedCoverage.hit > selRecall.hit) {
      invariantErrors.push(`${key}: emittedCoverage (${r.emittedCoverage.hit}) > selectedRecall (${selRecall.hit})`);
    }
    if (r.semantic.total > 0 && r.semantic.notRun === r.semantic.total && r.semantic.passRate !== null) {
      invariantErrors.push(`${key}: semantic passRate must be null when 0 cases executed (got ${r.semantic.passRate})`);
    }
    for (const c of r.cases) {
      if (c.deliveredFullUids.length + c.deliveredReferenceUids.length !== c.emittedUids.length) {
        invariantErrors.push(`${key}/${c.id}: full+ref !== emittedUids`);
      }
    }
  }
  if (invariantErrors.length > 0) {
    console.error("[-] INVARIANT FAILURE:");
    for (const e of invariantErrors) console.error(`  - ${e}`);
    return 1;
  }

  const thresholdHash = sha256Json(DEFAULT_THRESHOLDS);

  if (initLock || rebaseline) {
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    const payload = {
      lockedAt: new Date().toISOString(),
      mode: initLock ? "initial-m0-baseline" : "rebaseline",
      reason: reason ?? "Freeze v0.5.1 baseline metrics and held-out split hashes.",
      nodeVersion: process.version,
      platform: `${os.platform()}-${os.arch()}`,
      minScore,
      thresholds: DEFAULT_THRESHOLDS,
      thresholdHash,
      configHash,
      lockedFileHashes: fileHashes,
      lockedCorpusHashes: corpusHashes,
      reports,
    };
    fs.writeFileSync(lockPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
    console.log(`[+] Wrote baseline lock (${legacyMode ? "legacy" : "bm25f"}): ${path.relative(frameworkDir, lockPath)}`);
    for (const [key, r] of Object.entries(reports)) {
      const sel = r.selectedRecall ?? r.expectedRecall;
      console.log(
        `  ${key.padEnd(12)} strat=${r.strategy ?? r.mode} cand=${r.candidateRecallAtK.hit}/${r.candidateRecallAtK.total} ` +
        `sel=${sel.hit}/${sel.total} del=${r.deliveredCoverage.hit}/${r.deliveredCoverage.total} ` +
        `noise=${r.noise.count}/${r.noise.totalReturned} (${r.noise.rate}) ` +
        `mrr=${r.mrr ?? "n/a"} ndcg=${r.ndcg ?? "n/a"} mustAbstainFP=${r.mustAbstain.falseActivations}/${r.mustAbstain.total}`,
      );
    }
    return 0;
  }

  if (!fs.existsSync(lockPath)) {
    console.error(`[-] Missing baseline lock (${lockPath}). Run with --init-lock first.`);
    return 1;
  }

  const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
  const failures = [];

  for (const [relFile, expectedHash] of Object.entries(lock.lockedFileHashes)) {
    const actualHash = fileHashes[relFile];
    if (actualHash !== expectedHash) {
      failures.push(`LOCK_TAMPER: ${relFile} hash changed (${expectedHash.slice(0, 10)} -> ${actualHash?.slice(0, 10)})`);
    }
  }
  if (lock.thresholdHash !== thresholdHash) {
    failures.push(`LOCK_TAMPER: DEFAULT_THRESHOLDS hash changed`);
  }
  if (lock.configHash && lock.configHash !== configHash) {
    failures.push(`LOCK_TAMPER: effective config hash changed (${lock.configHash.slice(0, 10)} -> ${configHash.slice(0, 10)})`);
  }
  if (lock.lockedCorpusHashes) {
    for (const [relDir, expectedHash] of Object.entries(lock.lockedCorpusHashes)) {
      const actualHash = corpusHashes[relDir];
      if (actualHash !== expectedHash) {
        failures.push(`LOCK_TAMPER: corpus ${relDir} hash changed (${expectedHash.slice(0, 10)} -> ${actualHash?.slice(0, 10)})`);
      }
    }
  }

  console.log(`=== v0.5 Drift Guard Scorecard (${legacyMode ? "legacy" : "bm25f-lexical"} vs. locked baseline) ===`);
  for (const spec of LOCKED_SUITES) {
    const base = lock.reports[spec.key];
    const curr = reports[spec.key];
    const diff = diffEvalReports(base, curr);
    const sel = curr.selectedRecall ?? curr.expectedRecall;
    const fmtD = (n) => `${n >= 0 ? "+" : ""}${n}`;
    console.log(
      `  ${spec.key.padEnd(12)} cand=${curr.candidateRecallAtK.hit}/${curr.candidateRecallAtK.total} (${fmtD(diff.candidateRecallDelta)}) ` +
      `sel=${sel.hit}/${sel.total} (${fmtD(diff.selectedRecallDelta)}) ` +
      `del=${curr.deliveredCoverage.hit}/${curr.deliveredCoverage.total} (${fmtD(diff.deliveredCoverageDelta)}) ` +
      `noise=${curr.noise.count}/${curr.noise.totalReturned} (${fmtD(diff.noiseRateDelta)}) ` +
      `mrr=${curr.mrr ?? "n/a"} mustAbstainFP=${curr.mustAbstain.falseActivations}/${curr.mustAbstain.total} (${fmtD(diff.mustAbstainDelta)})`,
    );

    if (diff.strategyMismatch) {
      failures.push(`STRATEGY_MISMATCH[${spec.key}]: baseline=${base.strategy} current=${curr.strategy}`);
    }
    if (diff.candidateRecallDelta < -DEFAULT_THRESHOLDS.maxRecallDropPp) {
      failures.push(`CANDIDATE_RECALL_REGRESSION[${spec.key}]: dropped by ${diff.candidateRecallDelta} (limit -${DEFAULT_THRESHOLDS.maxRecallDropPp})`);
    }
    if (diff.selectedRecallDelta < -DEFAULT_THRESHOLDS.maxRecallDropPp) {
      failures.push(`SELECTED_RECALL_REGRESSION[${spec.key}]: dropped by ${diff.selectedRecallDelta} (limit -${DEFAULT_THRESHOLDS.maxRecallDropPp})`);
    }
    if (diff.deliveredCoverageDelta < -DEFAULT_THRESHOLDS.maxRecallDropPp) {
      failures.push(`DELIVERED_COVERAGE_REGRESSION[${spec.key}]: dropped by ${diff.deliveredCoverageDelta} (limit -${DEFAULT_THRESHOLDS.maxRecallDropPp})`);
    }
    if (strictAbstain && curr.mustAbstain.falseActivations > 0) {
      failures.push(`MUST_ABSTAIN_BREACH[${spec.key}]: ${curr.mustAbstain.falseActivations}/${curr.mustAbstain.total} emitted entries`);
    } else if (diff.mustAbstainDelta > 0) {
      failures.push(`MUST_ABSTAIN_REGRESSION[${spec.key}]: +${diff.mustAbstainDelta} new false activation(s)`);
    }
  }

  if (failures.length > 0) {
    console.error("\n[-] DRIFT GUARD TRIPPED:");
    for (const f of failures) console.error(`  - ${f}`);
    return 1;
  }
  console.log("[+] Drift guard PASSED (hashes intact, invariants hold, no regressions vs. baseline).");
  return 0;
}

try {
  process.exitCode = await run();
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
