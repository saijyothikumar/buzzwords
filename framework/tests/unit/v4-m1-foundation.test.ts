import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMicroChecklistDetailed } from "../../src/checklist/formatter.js";
import { loadConfig } from "../../src/config/loader.js";
import { withRuntimePaths } from "../../src/config/runtime-paths.js";
import { scoreEntriesWithDecisionDetailed } from "../../src/decision/gemini-decision.js";
import { evaluateSuite } from "../../src/eval/runner.js";
import { compileGraph, compileWithConfig } from "../../src/graph/compiler.js";
import type { MatchResult } from "../../src/matcher/matcher.js";
import { runSelectionWithTrace } from "../../src/matcher/pipeline.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";
import type { CompiledGraph, GraphNode } from "../../src/schemas/graph.js";
import { ProbeSuiteSchema } from "../../src/schemas/hooks.js";

const tempDirs: string[] = [];
function makeTmp(prefix = "bw-m1-v4-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function makeNode(overrides: Partial<GraphNode> & { uid: string; name: string; domain: string }): GraphNode {
  return {
    slug: overrides.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    type: "entry",
    kind: "rule",
    priority: "situational",
    status: "active",
    summary: `Summary for ${overrides.name}.`,
    aliases: [],
    signals: [],
    tags: [],
    facets: {},
    minimums: [],
    related: [],
    conflicts: [],
    sameAs: [],
    distinctFrom: [],
    supersedes: [],
    dependsOn: [],
    filePath: `${overrides.domain}/${overrides.uid}.md`,
    lineStart: 1,
    parser: "frontmatter-node",
    extras: {},
    ...overrides,
  };
}

function makeConfig(root: string, overrides?: Partial<ResolvedBuzzwordsConfig["decision"]>): ResolvedBuzzwordsConfig {
  const parsed = BuzzwordsConfigSchema.parse({
    configVersion: 1,
    decision: { enabled: false, ...overrides },
  });
  return {
    ...parsed,
    configPath: path.join(root, "buzzwords.config.yaml"),
    baseDir: root,
    resolvedPaths: {
      sourcesDir: path.join(root, "sources"),
      indexDir: path.join(root, "index"),
      stateDir: path.join(root, "state"),
      parkingDir: path.join(root, "state", "parking"),
      telemetryFile: path.join(root, "state", "telemetry.jsonl"),
    } as ResolvedBuzzwordsConfig["resolvedPaths"],
  };
}

describe("v0.4.0 Milestone 1 foundation fixes", () => {
  it("uses compileWithConfig so overlay sources and layer metadata survive uniformly", () => {
    const root = makeTmp();
    const sourcesDir = path.join(root, "sources");
    const projectDir = path.join(root, "proj");
    const overlayDir = path.join(projectDir, ".buzzwords", "sources");
    fs.mkdirSync(path.join(sourcesDir, "backend"), { recursive: true });
    fs.mkdirSync(path.join(overlayDir, "backend"), { recursive: true });
    fs.mkdirSync(path.join(projectDir, ".git"), { recursive: true });

    fs.writeFileSync(
      path.join(sourcesDir, "backend", "be01.md"),
      "---\nid: BE-01\nname: cache-invalidation\ntype: entry\nkind: rule\nsummary: Base rule.\n---\nBase body.\n",
    );
    fs.writeFileSync(
      path.join(overlayDir, "backend", "be01.md"),
      "---\nid: BE-01\nname: cache-invalidation\ntype: entry\nkind: rule\nsummary: Project override.\n---\nOverride body.\n",
    );
    fs.writeFileSync(
      path.join(overlayDir, "backend", "be90.md"),
      "---\nid: BE-90\nname: idempotency-key\ntype: entry\nkind: rule\nsummary: Team rule.\n---\nTeam body.\n",
    );

    const baseCfg = makeConfig(root);
    const runtimeCfg = withRuntimePaths(baseCfg, { dataDir: path.join(root, "data"), projectDir });
    const compiled = compileWithConfig(runtimeCfg);
    const be01 = compiled.graph.nodes.find((n) => n.uid === "backend:BE-01");
    const be90 = compiled.graph.nodes.find((n) => n.uid === "backend:BE-90");

    expect(be01?.summary).toBe("Project override.");
    expect(be01?.layer).toBe("project");
    expect(be90?.layer).toBe("project");
  });

  it("derives coveredDomains and requiredMinimums only from actually delivered entries and allows first-entry soft overflow", () => {
    const n1 = makeNode({
      uid: "motion:BT-02",
      id: "BT-02",
      name: "press-feedback",
      domain: "motion",
      family: "buttons",
      summary: "Provide crisp immediate visual press feedback for interactive controls.",
    });
    const n2 = makeNode({
      uid: "security:SEC-01",
      id: "SEC-01",
      name: "parameterized-queries",
      domain: "security",
      summary: "Always bind query parameters separately from SQL command text so untrusted input cannot alter structure.",
    });
    const match: MatchResult = {
      query: "button sql",
      tokens: ["button", "sql"],
      dormant: false,
      matches: [
        { node: n1, score: 5, reasons: ["exact-id:BT-02"] },
        { node: n2, score: 4, reasons: ["exact-id:SEC-01"] },
      ],
      coveredDomains: ["motion", "security"],
      missingCategories: [],
      excluded: [],
      requiredMinimums: ["BT-01"],
      entryMinimums: {
        "motion:BT-02": ["BT-01"],
      },
    } as MatchResult;

    const tight = formatMicroChecklistDetailed(match, {
      maxItems: 10,
      maxTokens: 55,
      softOverflowPct: 35,
      hardMaxTokens: 90,
      detailLevel: "standard",
    });
    expect(tight.deliveredFullUids).toEqual(["motion:BT-02"]);
    expect(tight.deferredUids).toEqual(["security:SEC-01"]);
    expect(tight.deliveredDomains).toEqual(["motion"]);
    expect(tight.text).toContain("Covered domains: motion");
    expect(tight.text).not.toContain("security");

    const huge = makeNode({
      uid: "api:API-01",
      id: "API-01",
      name: "long-rule",
      domain: "api",
      summary: "A ".repeat(80) + "very long rule that exceeds the target slightly.",
    });
    const singleRes: MatchResult = {
      query: "long-rule",
      tokens: ["long-rule"],
      dormant: false,
      matches: [{ node: huge, score: 5, reasons: ["exact-id:API-01"] }],
      coveredDomains: ["api"],
      missingCategories: [],
      excluded: [],
      requiredMinimums: [],
    };
    const firstOverflow = formatMicroChecklistDetailed(singleRes, {
      maxItems: 5,
      maxTokens: 50,
      softOverflowPct: 80,
      hardMaxTokens: 120,
      detailLevel: "standard",
    });
    expect(firstOverflow.deliveredFullUids).toEqual(["api:API-01"]);
    expect(firstOverflow.deliveredReferenceUids).toEqual([]);

    const refOnly = formatMicroChecklistDetailed(singleRes, {
      maxItems: 5,
      maxTokens: 32,
      softOverflowPct: 0,
      hardMaxTokens: 38,
      detailLevel: "standard",
    });
    expect(refOnly.deliveredFullUids).toEqual([]);
    expect(refOnly.deliveredReferenceUids).toEqual(["api:API-01"]);
    expect(refOnly.text).toContain("buzzwords expand api:API-01");

    const impossible = formatMicroChecklistDetailed(singleRes, {
      maxItems: 5,
      maxTokens: 10,
      softOverflowPct: 0,
      hardMaxTokens: 15,
      detailLevel: "standard",
    });
    expect(impossible.emittedUids).toEqual([]);
    expect(impossible.deliveredFullUids).toEqual([]);
    expect(impossible.deliveredReferenceUids).toEqual([]);
  });

  it("reports unexecuted semantic eval cases as not_run and measures both dormant and non-dormant accuracy", () => {
    const root = makeTmp();
    const { graph } = compileGraph({
      sourcesDir: path.resolve("tests/fixtures/sources"),
      indexDir: path.join(root, "index"),
    });
    const suite = ProbeSuiteSchema.parse({
      name: "split-eval",
      cases: [
        {
          id: "lex-hit",
          prompt: "cache invalidation",
          requires: "lexical",
          expectInclude: ["backend:BE-01"],
          expectDormant: false,
        },
        {
          id: "lex-dormant",
          prompt: "bake sourdough bread",
          requires: "lexical",
          expectDormant: true,
        },
        {
          id: "sem-not-run",
          prompt: "users see old data after saving",
          requires: "semantic",
          expectInclude: ["backend:BE-01"],
          expectDormant: false,
        },
      ],
    });
    const report = evaluateSuite(graph, suite);
    const semCase = report.cases.find((c) => c.id === "sem-not-run");
    expect(semCase?.status).toBe("not_run");
    expect(report.semantic.notRun).toBe(1);
    expect(report.semantic.passed).toBe(0);
    expect(report.dormancyAccuracy.total).toBe(2);
    expect(report.dormancyAccuracy.correct).toBe(2);
  });

  it("discloses eligibleCount vs evaluatedCount beyond 60 entries and supports configurable route caps", async () => {
    const entries = Array.from({ length: 75 }, (_, i) =>
      makeNode({
        uid: `api:E-${String(i).padStart(2, "0")}`,
        id: `E-${String(i).padStart(2, "0")}`,
        name: `rule-${i}`,
        domain: "api",
      }),
    );
    const mockFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { questions: Record<string, unknown> };
      const answers: Record<string, unknown> = {};
      for (const k of Object.keys(body.questions)) {
        answers[k] = { type: "noul", noul: k === "e_68" ? 0.92 : 0.05, confidence: 0.9 };
      }
      return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 400 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const scored = await scoreEntriesWithDecisionDetailed(
      {
        enabled: true,
        model: "gemini-decision-2",
        apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
        apiKeyEnvVar: "GEMINI_API_KEY",
        confidenceThreshold: 0.7,
        timeoutMs: 800,
        useFor: { routing: true, reranking: true, generalizability: true },
      },
      "rule beyond sixty",
      entries,
      mockFetch as unknown as typeof fetch,
      { GEMINI_API_KEY: "test-key" },
    );
    expect(scored.meta.eligibleCount).toBe(75);
    expect(scored.meta.evaluatedCount).toBe(60);

    const wider = await scoreEntriesWithDecisionDetailed(
      {
        enabled: true,
        model: "gemini-decision-2",
        apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
        apiKeyEnvVar: "GEMINI_API_KEY",
        confidenceThreshold: 0.7,
        timeoutMs: 800,
        useFor: { routing: true, reranking: true, generalizability: true },
      },
      "rule beyond sixty",
      entries,
      mockFetch as unknown as typeof fetch,
      { GEMINI_API_KEY: "test-key" },
      { maxCandidates: 100 },
    );
    expect(wider.meta.eligibleCount).toBe(75);
    expect(wider.meta.evaluatedCount).toBe(75);
    expect(wider.scores?.get("api:E-68")).toBeCloseTo(0.92);
  });

  it("reranks before truncation and separates changedMembership from changedOrder; semantic route promotes minimums and edges", async () => {
    const fam = makeNode({
      uid: "motion:buttons",
      name: "buttons",
      domain: "motion",
      type: "family",
      minimums: ["BT-01"],
    });
    const bt01 = makeNode({
      uid: "motion:BT-01",
      id: "BT-01",
      name: "reduced-motion",
      domain: "motion",
      family: "buttons",
      priority: "always",
    });
    const bt02 = makeNode({
      uid: "motion:BT-02",
      id: "BT-02",
      name: "press-feedback",
      domain: "motion",
      family: "buttons",
      dependsOn: ["BT-01"],
      summary: "Button tactile press animation",
    });
    const graph: CompiledGraph = {
      meta: {
        graphSchemaVersion: "1.0.0",
        engineVersion: "0.4.0",
        sourceHash: "abc123def456",
        generatedAt: new Date().toISOString(),
        stats: { domains: 1, nodes: 3, edges: 1, parked: 0, diagnostics: 0, filesScanned: 1 },
      },
      domains: [
        {
          id: "motion",
          title: "Motion",
          description: "",
          triggers: ["motion"],
          negativeTriggers: [],
          facets: {},
          priorityScale: ["always", "situational", "niche"],
          fallbackScale: null,
          sourcePath: "motion/domain.yaml",
        },
      ],
      nodes: [fam, bt01, bt02],
      edges: [{ from: "motion:BT-02", to: "motion:BT-01", type: "depends-on" }],
      invertedIndex: {
        tactile: ["motion:BT-02"],
        reduced: ["motion:BT-01"],
        button: ["motion:BT-01", "motion:BT-02"],
      },
      diagnostics: [],
    };

    const root = makeTmp();
    const cfg = makeConfig(root, {
      enabled: true,
      useFor: { routing: true, reranking: true, generalizability: false },
    });
    cfg.selection.maxChecklistItems = 1;
    process.env.GEMINI_API_KEY = "test-key";
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: string, init?: RequestInit) => {
          const body = JSON.parse(String(init?.body ?? "{}")) as { questions: Record<string, { instructions: string }> };
          const answers: Record<string, unknown> = {};
          for (const [k, q] of Object.entries(body.questions)) {
            const hit = q.instructions.includes("press-feedback");
            answers[k] = { type: "noul", noul: hit ? 0.95 : 0.1, confidence: 0.95 };
          }
          return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 100 } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }),
      );

      // Dormant prompt -> semantic route should pick BT-02, promote BT-01 minimum, and attach depends-on edge
      cfg.selection.maxChecklistItems = 3;
      const routed = await runSelectionWithTrace(graph, "zero overlap query for squishy click", cfg);
      expect(routed.match.matches.map((m) => m.node.uid)).toEqual(["motion:BT-02", "motion:BT-01"]);
      expect(routed.match.matches[0]?.relatedEdges?.some((e) => e.type === "depends-on")).toBe(true);
      expect(routed.trace.semantic?.changedMembership).toBe(true);

      // Rerank before truncation (legacy v0.4.0 scorer): maxItems = 1, lexical favors BT-01 (always) over BT-02 (situational), rerank promotes BT-02
      cfg.selection.strategy = "legacy";
      cfg.selection.maxChecklistItems = 1;
      const reranked = await runSelectionWithTrace(graph, "button tactile reduced", cfg);
      expect(reranked.match.matches[0]?.node.uid).toBe("motion:BT-02");
      expect(reranked.trace.semantic?.changedMembership).toBe(true);
      expect(reranked.trace.semantic?.changedOrder).toBe(true);
    } finally {
      delete process.env.GEMINI_API_KEY;
      vi.unstubAllGlobals();
    }
  });

  it("drops dead activeChecklistFile and harness.adapter from active config contract", () => {
    const cfg = loadConfig(path.resolve("../plugin/buzzwords.config.yaml"));
    expect("activeChecklistFile" in cfg.resolvedPaths).toBe(false);
    expect("harness" in cfg).toBe(false);
  });
});
