import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { selectSemanticShortlist } from "../../src/decision/gemini-decision.js";
import { compileGraph } from "../../src/graph/compiler.js";
import { runSelectionWithTrace } from "../../src/matcher/pipeline.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";

function makeCfg(tmp: string): ResolvedBuzzwordsConfig {
  const parsed = BuzzwordsConfigSchema.parse({
    configVersion: 1,
    telemetry: { enabled: false },
    decision: {
      enabled: true,
      apiKeyEnvVar: "TEST_GEMINI_KEY",
      rejectThreshold: 0.35,
      useFor: { routing: true, reranking: true, generalizability: true },
    },
  });
  return {
    ...parsed,
    configPath: path.join(tmp, "buzzwords.config.yaml"),
    baseDir: tmp,
    resolvedPaths: {
      sourcesDir: path.join(tmp, "sources"),
      indexDir: path.join(tmp, "index"),
      stateDir: path.join(tmp, "state"),
      parkingDir: path.join(tmp, "state", "parking"),
      telemetryFile: path.join(tmp, "state", "telemetry.jsonl"),
    },
  };
}

describe("v0.5 M4 semantic rejection & shortlist coverage", () => {
  it("rejects automatic candidate when semantic provider returns low probability (never falls back to lexical)", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-m4-"));
    try {
      const { graph } = compileGraph({
        sourcesDir: path.resolve("tests/fixtures/eval/seed-corpus"),
        indexDir: path.join(tmp, "idx"),
      });
      const cfg = makeCfg(tmp);
      const mockFetch: typeof fetch = async () =>
        new Response(
          JSON.stringify({
            answers: {
              c_0: { type: "noul", noul: 0.04, confidence: 0.96 },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );

      const { match, trace } = await runSelectionWithTrace(
        graph,
        "Check FE-01 before refactoring signals",
        cfg,
        undefined,
        { fetchImpl: mockFetch, env: { TEST_GEMINI_KEY: "dummy-key" } },
      );
      expect(match.dormant).toBe(true);
      expect(match.matches).toEqual([]);
      expect(trace.semantic?.status).toBe("invoked");
      expect(trace.semantic?.changedMembership).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("prioritizes lexically relevant candidates in selectSemanticShortlist beyond graph-order cap", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-short-"));
    try {
      const { graph } = compileGraph({
        sourcesDir: path.resolve("tests/fixtures/eval/seed-corpus"),
        indexDir: path.join(tmp, "idx"),
      });
      // Put a relevant target at the very end of the array, shortlist size = 3
      const target = graph.nodes.find((n) => n.uid === "security:SEC-03")!;
      const others = graph.nodes.filter((n) => n.uid !== target.uid);
      const ordered = [...others, target];
      const shortlist = selectSemanticShortlist(ordered, "dynamic ORDER BY SQL injection query", 3);
      expect(shortlist.map((n) => n.uid)).toContain("security:SEC-03");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
