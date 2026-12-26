import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { compileGraph } from "../dist/graph/compiler.js";
import { matchQuery } from "../dist/matcher/matcher.js";
import { rankCandidates } from "../dist/matcher/rankers.js";
import { ProbeSuiteSchema } from "../dist/schemas/hooks.js";

const frameworkDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function round4(v) {
  return Number(v.toFixed(4));
}

function scoreRankingList(tc, gotUids) {
  const req = new Set(tc.expectInclude);
  const acc = new Set(tc.acceptable);
  const bare = gotUids.map((u) => u.split(":").pop() ?? u);
  const hitReq = (u, b) => req.has(u) || req.has(b);
  const hitAcc = (u, b) => acc.has(u) || acc.has(b);
  let hits = 0;
  for (const inc of tc.expectInclude) {
    if (inc.includes(":") ? gotUids.includes(inc) : bare.includes(inc)) hits++;
  }
  let rr = 0;
  let dcg = 0;
  for (let i = 0; i < gotUids.length; i++) {
    const rel = hitReq(gotUids[i], bare[i]) ? 2 : hitAcc(gotUids[i], bare[i]) ? 1 : 0;
    if (rel === 2 && rr === 0) rr = 1 / (i + 1);
    if (rel > 0) dcg += (Math.pow(2, rel) - 1) / Math.log2(i + 2);
  }
  const ideal = [...tc.expectInclude.map(() => 2), ...tc.acceptable.map(() => 1)].slice(
    0,
    Math.max(gotUids.length, tc.expectInclude.length),
  );
  const idcg = ideal.reduce((s, r, i) => s + (Math.pow(2, r) - 1) / Math.log2(i + 2), 0);
  return { hits, total: tc.expectInclude.length, rr, ndcg: idcg > 0 ? dcg / idcg : null };
}

function evalRanker(name, graph, suites, fn) {
  const t0 = performance.now();
  const bySuite = {};
  for (const { key, suite } of suites) {
    let hit = 0;
    let total = 0;
    let noise = 0;
    let returned = 0;
    let abstainFp = 0;
    let abstainTotal = 0;
    const rrs = [];
    const ndcgs = [];

    for (const tc of suite.cases) {
      if (tc.requires === "semantic") continue;
      const got = fn(graph, tc.prompt, tc.excludeDomains);
      const allowed = new Set([...tc.expectInclude, ...tc.acceptable]);
      const bare = got.map((u) => u.split(":").pop() ?? u);
      const caseNoise = got.filter((u, i) => !allowed.has(u) && !allowed.has(bare[i])).length;
      noise += caseNoise;
      returned += got.length;
      if (tc.mustAbstain) {
        abstainTotal++;
        if (got.length > 0) abstainFp++;
      }
      if (tc.expectInclude.length > 0) {
        const s = scoreRankingList(tc, got);
        hit += s.hits;
        total += s.total;
        rrs.push(s.rr);
        if (s.ndcg !== null) ndcgs.push(s.ndcg);
      }
    }
    bySuite[key] = {
      recall: `${hit}/${total}`,
      recallRate: total > 0 ? round4(hit / total) : 1,
      noise: `${noise}/${returned}`,
      noiseRate: returned > 0 ? round4(noise / returned) : 0,
      mrr: rrs.length > 0 ? round4(rrs.reduce((a, b) => a + b, 0) / rrs.length) : null,
      ndcg: ndcgs.length > 0 ? round4(ndcgs.reduce((a, b) => a + b, 0) / ndcgs.length) : null,
      mustAbstainFp: `${abstainFp}/${abstainTotal}`,
    };
  }
  const elapsedMs = Number((performance.now() - t0).toFixed(2));
  return { name, elapsedMs, suites: bySuite };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-bakeoff-"));
try {
  const seedGraph = compileGraph({
    sourcesDir: path.join(frameworkDir, "tests/fixtures/eval/seed-corpus"),
    indexDir: path.join(tmp, "seed"),
  }).graph;
  const fixtureGraph = compileGraph({
    sourcesDir: path.join(frameworkDir, "tests/fixtures/sources"),
    indexDir: path.join(tmp, "fix"),
  }).graph;

  const load = (rel) =>
    ProbeSuiteSchema.parse(parseYaml(fs.readFileSync(path.join(frameworkDir, rel), "utf8")));

  const seedSuites = [
    { key: "seedTuning", suite: load("tests/fixtures/eval/v5-seed-tuning.yaml") },
    { key: "mustAbstain", suite: load("tests/fixtures/eval/v5-must-abstain.yaml") },
  ];
  const fixSuites = [{ key: "fixtures", suite: load("tests/fixtures/eval/retrieval-eval.yaml") }];

  // Compare A (control minScore=1), A2 (control minScore=2), B (native-idf), C (native bm25f)
  // NOTE: Activation gate is intentionally held identical & simple for pre-M3 bake-off fairness!
  const rankerGate = (ranker, threshold) => (g, q, excl) =>
    rankCandidates(g, q, { ranker, excludeDomains: excl, candidateLimit: 6 })
      .filter((c) => c.rankScore >= threshold && !c.evidence.isQuotedMetaRef && !c.evidence.clauseNegated)
      .map((c) => c.node.uid);

  const candidates = [
    {
      name: "A-control-minScore1",
      fn: (g, q, excl) => matchQuery(g, q, { minScore: 1, maxItems: 6, excludeDomains: excl }).matches.map((m) => m.node.uid),
    },
    {
      name: "A-control-minScore2",
      fn: (g, q, excl) => matchQuery(g, q, { minScore: 2, maxItems: 6, excludeDomains: excl }).matches.map((m) => m.node.uid),
    },
    { name: "B-native-idf-t2.2", fn: rankerGate("native-idf", 2.2) },
    { name: "C-native-bm25f-t2.5", fn: rankerGate("bm25f", 2.5) },
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    note: "Tuning + regression + must-abstain ONLY (held-out kept untouched until owner decision gate).",
    results: candidates.map((c) => ({
      name: c.name,
      seed: evalRanker(c.name, seedGraph, seedSuites, c.fn),
      fixtures: evalRanker(c.name, fixtureGraph, fixSuites, c.fn),
    })),
  };

  console.log(JSON.stringify(report, null, 2));
  const outArg = process.argv.find((a) => a.startsWith("--out="));
  if (outArg) {
    const absOut = path.resolve(frameworkDir, outArg.slice(6));
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2) + "\n", "utf8");
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
