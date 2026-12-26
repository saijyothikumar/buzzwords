import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { compileGraph } from "../../src/graph/compiler.js";
import { buildMatchResultFromActivation, evaluateActivation } from "../../src/matcher/activation.js";
import { rankCandidates } from "../../src/matcher/rankers.js";
import { ProbeSuiteSchema } from "../../src/schemas/hooks.js";

function withSeed(fn: (g: ReturnType<typeof compileGraph>["graph"]) => void) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-m3-"));
  try {
    fn(compileGraph({ sourcesDir: path.resolve("tests/fixtures/eval/seed-corpus"), indexDir: path.join(tmp, "idx") }).graph);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

describe("v0.5 M3 activation & abstention policy", () => {
  it("achieves 0/10 false activations on v5-must-abstain.yaml", () => {
    withSeed((graph) => {
      const suite = ProbeSuiteSchema.parse(
        parseYaml(fs.readFileSync(path.resolve("tests/fixtures/eval/v5-must-abstain.yaml"), "utf8")),
      );
      const breaches: Array<{ id: string; uids: string[] }> = [];
      for (const tc of suite.cases) {
        const ranked = rankCandidates(graph, tc.prompt, { ranker: "bm25f", candidateLimit: 10 });
        const decisions = ranked.map((c) => evaluateActivation(c, { mode: "auto" }));
        const res = buildMatchResultFromActivation(graph, tc.prompt, decisions, { maxItems: 6 });
        if (res.matches.length > 0) {
          breaches.push({ id: tc.id ?? "?", uids: res.matches.map((m) => m.node.uid) });
        }
      }
      expect(breaches).toEqual([]);
    });
  });

  it("keeps 100% recall on v5-seed-tuning positives with near-zero noise", () => {
    withSeed((graph) => {
      const suite = ProbeSuiteSchema.parse(
        parseYaml(fs.readFileSync(path.resolve("tests/fixtures/eval/v5-seed-tuning.yaml"), "utf8")),
      );
      let hit = 0;
      let total = 0;
      let noise = 0;
      let returned = 0;
      for (const tc of suite.cases) {
        const ranked = rankCandidates(graph, tc.prompt, { ranker: "bm25f", candidateLimit: 10 });
        const decisions = ranked.map((c) => evaluateActivation(c, { mode: "auto" }));
        const res = buildMatchResultFromActivation(graph, tc.prompt, decisions, { maxItems: 6 });
        const got = res.matches.map((m) => m.node.uid);
        if (tc.expectDormant) {
          expect(got, `expected dormant on ${tc.id}`).toEqual([]);
        }
        for (const exp of tc.expectInclude) {
          total++;
          if (got.includes(exp)) hit++;
        }
        const allowed = new Set([...tc.expectInclude, ...tc.acceptable]);
        noise += got.filter((u) => !allowed.has(u)).length;
        returned += got.length;
      }
      expect(hit).toBe(total);
      expect(noise / Math.max(1, returned)).toBeLessThan(0.25);
    });
  });

  it("manual mode retains discovery recall even for weak single-term queries", () => {
    withSeed((graph) => {
      const ranked = rankCandidates(graph, "deterministic", { ranker: "bm25f", candidateLimit: 5 });
      expect(ranked.length).toBeGreaterThan(0);
      const autoDec = evaluateActivation(ranked[0]!, { mode: "auto" });
      const manualDec = evaluateActivation(ranked[0]!, { mode: "manual" });
      expect(autoDec.outcome).not.toBe("qualified");
      expect(manualDec.outcome).toBe("qualified");
    });
  });

  it("does not allow graph minimum promotion to reintroduce an explicitly rejected/negated entry", () => {
    withSeed((graph) => {
      const edge = graph.edges.find((e) => e.type === "minimum-of");
      if (!edge) return;
      const toNode = graph.nodes.find((n) => n.uid === edge.to)!;
      const fromNode = graph.nodes.find((n) => n.uid === edge.from)!;
      const mkCand = (node: typeof toNode, exactId: boolean, negated: boolean) => ({
        node,
        rankScore: exactId ? 6 : 1,
        reasons: [],
        evidence: {
          exactUid: exactId, exactId, exactName: false, matchedAliases: [], matchedSignals: [],
          matchedFacets: [], phraseHits: 0, proximityScore: 0, strongFieldTerms: [], summaryTerms: [],
          proseOnlyTerms: [], distinctStrongCount: 0, topIdf: 0, isQuotedMetaRef: false,
          clauseNegated: negated, domainTriggerHit: false, matchedDomainTriggers: [],
        },
      });
      const res = buildMatchResultFromActivation(
        graph,
        "test",
        [
          { candidate: mkCand(toNode, true, false), outcome: "qualified", reason: "exact_match" },
          { candidate: mkCand(fromNode, false, true), outcome: "abstain", reason: "negated_clause" },
        ],
        { maxItems: 6 },
      );
      expect(res.matches.map((m) => m.node.uid)).not.toContain(fromNode.uid);
    });
  });
});
