import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { compileGraph } from "../../src/graph/compiler.js";
import {
  diffEvalReports,
  evaluateSuite,
  type EvalReport,
} from "../../src/eval/runner.js";
import { ProbeSuiteSchema } from "../../src/schemas/hooks.js";

function withSeedGraph(fn: (graph: ReturnType<typeof compileGraph>["graph"]) => void) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-m0-"));
  try {
    const { graph } = compileGraph({
      sourcesDir: path.resolve("tests/fixtures/eval/seed-corpus"),
      indexDir: path.join(tmp, "index"),
    });
    fn(graph);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

describe("v0.5 M0 eval runner invariants", () => {
  it("reports passRate: null when zero semantic cases execute (never 1.0)", () => {
    withSeedGraph((graph) => {
      const suite = ProbeSuiteSchema.parse({
        name: "semantic-only",
        cases: [
          {
            id: "sem-1",
            requires: "semantic",
            prompt: "Invoice loses one cent from binary floats",
            expectInclude: ["database:DB-05"],
            expectDormant: false,
          },
        ],
      });
      const report = evaluateSuite(graph, suite);
      expect(report.semantic.total).toBe(1);
      expect(report.semantic.notRun).toBe(1);
      expect(report.semantic.passRate).toBeNull();
      expect(report.all.passRate).toBeNull();
      expect(report.semanticBreakdown.skipped).toBe(1);
    });
  });

  it("fails mustAbstain canary when any entry is emitted", () => {
    withSeedGraph((graph) => {
      const suite = ProbeSuiteSchema.parse({
        name: "canary-fail",
        cases: [
          {
            id: "css-shade",
            mustAbstain: true,
            expectDormant: true,
            prompt: "Change the footer background shade to a darker grey",
          },
        ],
      });
      const report = evaluateSuite(graph, suite, { minScore: 1 });
      expect(report.mustAbstain.total).toBe(1);
      expect(report.mustAbstain.falseActivations).toBe(1);
      expect(report.cases[0]?.passed).toBe(false);
      expect(report.cases[0]?.failures.some((f) => f.startsWith("must_abstain_breach"))).toBe(true);
    });
  });

  it("fails case when maxNoise is exceeded even if expectInclude hits", () => {
    withSeedGraph((graph) => {
      const suite = ProbeSuiteSchema.parse({
        name: "noise-cap",
        cases: [
          {
            id: "pooler-no-noise",
            prompt: "Connection pool exhausted and random tenant sees wrong timezone",
            expectInclude: ["database:DB-03"],
            acceptable: ["database:DB-05"],
            maxNoise: 0,
            expectDormant: false,
          },
        ],
      });
      const report = evaluateSuite(graph, suite, { minScore: 1 });
      expect(report.cases[0]?.gotUids).toContain("database:DB-03");
      expect(report.cases[0]?.noiseUids.length).toBeGreaterThan(0);
      expect(report.cases[0]?.passed).toBe(false);
      expect(report.cases[0]?.failures.some((f) => f.startsWith("max_noise_exceeded:"))).toBe(true);
    });
  });

  it("fails requireDelivered when budget truncates an expected item out of emittedUids", () => {
    withSeedGraph((graph) => {
      const suite = ProbeSuiteSchema.parse({
        name: "delivery-check",
        cases: [
          {
            id: "multi-tight-budget",
            prompt: "Slow report query ignores index and revenue totals disagree across reports",
            expectInclude: ["database:DB-01", "reporting:RPT-05"],
            requireDelivered: true,
            expectDormant: false,
          },
        ],
      });
      const report = evaluateSuite(graph, suite, {
        minScore: 1,
        maxItems: 6,
        format: { maxItems: 6, maxTokens: 60 },
      });
      expect(report.cases[0]?.passed).toBe(false);
      expect(report.cases[0]?.failures.some((f) => f.startsWith("not_delivered:"))).toBe(true);
      expect(report.deliveredCoverage.rate).toBeLessThan(report.candidateRecallAtK.rate);
    });
  });

  it("computes MRR, nDCG, unjudged count, and paired diffEvalReports accurately", () => {
    withSeedGraph((graph) => {
      const suite = ProbeSuiteSchema.parse({
        name: "ir-metrics",
        cases: [
          {
            id: "exact-fe01",
            category: "exact_id",
            prompt: "Check FE-01 before refactoring signals",
            expectInclude: ["frontend:FE-01"],
            unjudged: ["frontend:FE-02"],
            expectDormant: false,
          },
          {
            id: "dormant-recipe",
            category: "dormancy",
            mustAbstain: true,
            prompt: "Suggest a vegetarian pasta recipe with garlic and spinach",
            expectDormant: true,
          },
        ],
      });
      const r1: EvalReport = evaluateSuite(graph, suite, { minScore: 1 });
      const r2: EvalReport = evaluateSuite(graph, suite, { minScore: 2 });
      expect(r1.mrr).toBeGreaterThan(0);
      expect(r1.ndcg).toBeGreaterThan(0);
      expect(r1.perCategory.exact_id?.total).toBe(1);
      expect(r1.perCategory.dormancy?.total).toBe(1);
      expect(typeof r1.unjudgedCount).toBe("number");
      const delta = diffEvalReports(r1, r2);
      expect(delta.suite).toBe("ir-metrics");
      expect(delta.noiseRateDelta).toBeLessThanOrEqual(0);
    });
  });
});
