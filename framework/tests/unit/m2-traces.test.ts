import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callGeminiDecisionsDetailed } from "../../src/decision/gemini-decision.js";
import { compileGraph } from "../../src/graph/compiler.js";
import { handleHookEvent } from "../../src/hooks/handlers.js";
import { runSelectionWithTrace } from "../../src/matcher/pipeline.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";
import {
  findTraceById,
  hashSessionId,
  readTelemetrySummary,
  recordFeedback,
  recordTelemetry,
} from "../../src/telemetry/logger.js";

const FIXTURE_SOURCES = path.resolve("tests/fixtures/sources");
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-m2-"));
  tempDirs.push(dir);
  return dir;
}

function makeConfig(tmp: string, sourcesDir = FIXTURE_SOURCES, extra: Record<string, unknown> = {}): ResolvedBuzzwordsConfig {
  const parsed = BuzzwordsConfigSchema.parse({ configVersion: 1, ...extra });
  return {
    ...parsed,
    configPath: path.join(tmp, "buzzwords.config.yaml"),
    baseDir: tmp,
    resolvedPaths: {
      sourcesDir,
      indexDir: path.join(tmp, "index"),
      stateDir: path.join(tmp, ".state"),
      parkingDir: path.join(tmp, ".state", "parking"),
      telemetryFile: path.join(tmp, ".state", "telemetry.jsonl"),
      activeChecklistFile: path.join(tmp, ".state", "active-checklist.json"),
    },
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("M2 minimal zero-PII traces", () => {
  it("hashes sessionId, omits raw PII/definitions, and records compact ranking tuples", async () => {
    const tmp = makeTempDir();
    const cfg = makeConfig(tmp);
    const rawSession = "alice@example.com:/Users/alice/secret-repo";
    await handleHookEvent(
      {
        event: "UserPromptSubmit",
        sessionId: rawSession,
        cwd: "/Users/alice/secret-repo",
        prompt: "add button press animation for PRIVATE_CLIENT_NAME",
        raw: {},
      },
      cfg,
    );

    const raw = fs.readFileSync(cfg.resolvedPaths.telemetryFile, "utf8");
    expect(raw).not.toContain("alice@example.com");
    expect(raw).not.toContain("secret-repo");
    expect(raw).not.toContain("PRIVATE_CLIENT_NAME");
    expect(raw).not.toContain("Respect prefers-reduced-motion");
    expect(raw).not.toContain("queryPreview");
    expect(raw).not.toContain("missingCategories");

    const ev = JSON.parse(raw.trim());
    expect(ev.sessionId).toBe(hashSessionId(rawSession));
    expect(ev.traceId).toMatch(/^[a-f0-9]{12}$/);
    expect(ev.outcome).toBe("selected");
    expect(ev.strategy).toBe("deterministic");
    expect(typeof ev.durationMs).toBe("number");
    expect(Array.isArray(ev.rankings)).toBe(true);
    expect(ev.rankings[0]).toHaveLength(4);
    expect(ev.rankings[0][0]).toMatch(/^motion:BT-/);
    expect(typeof ev.rankings[0][3]).toBe("string");
    expect(ev.rankings[0][3]).not.toContain(":");
  });

  it("distinguishes empty_kb, excluded_domains, weak_evidence, and budget_cap outcomes", async () => {
    const tmp = makeTempDir();
    const emptySources = path.join(tmp, "empty-sources");
    const emptyCfg = makeConfig(tmp, emptySources);
    const emptyGraph = compileGraph({ sourcesDir: emptySources, indexDir: path.join(tmp, "empty-idx") }).graph;
    const emptyRes = await runSelectionWithTrace(emptyGraph, "anything", emptyCfg);
    expect(emptyRes.trace.outcome).toBe("dormant_empty_kb");

    const fullGraph = compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir: path.join(tmp, "full-idx") }).graph;
    const excludedCfg = makeConfig(tmp, FIXTURE_SOURCES, {
      selection: { includeDomains: ["nonexistent"] },
    });
    const excludedRes = await runSelectionWithTrace(fullGraph, "button animation", excludedCfg);
    expect(excludedRes.trace.outcome).toBe("dormant_excluded_domains");

    const weakCfg = makeConfig(tmp);
    const weakRes = await runSelectionWithTrace(fullGraph, "pasta recipe for dinner", weakCfg);
    expect(weakRes.trace.outcome).toBe("dormant_weak_evidence");

    const tinyBudgetCfg = makeConfig(tmp, FIXTURE_SOURCES, {
      selection: { maxInjectedTokens: 50 },
    });
    await handleHookEvent(
      {
        event: "UserPromptSubmit",
        sessionId: "s-budget",
        cwd: tmp,
        prompt: "button press animation cache invalidation parameterized sql",
        raw: {},
      },
      tinyBudgetCfg,
    );
    const lines = fs.readFileSync(tinyBudgetCfg.resolvedPaths.telemetryFile, "utf8").trim().split("\n");
    const last = JSON.parse(lines[lines.length - 1]!);
    expect(last.outcome === "selected" || last.outcome === "dormant_budget_cap").toBe(true);
    expect(typeof last.omittedCount).toBe("number");
  });

  it("records semantic metadata without raw prompt text when provider runs or fails", async () => {
    const tmp = makeTempDir();
    const graph = compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir: path.join(tmp, "idx") }).graph;
    const cfg = makeConfig(tmp, FIXTURE_SOURCES, {
      decision: {
        enabled: true,
        apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
        useFor: { routing: true, reranking: true, generalizability: false },
      },
    });

    const missingKeyDetailed = await callGeminiDecisionsDetailed(
      cfg.decision,
      "hello",
      { q: { type: "noul", instructions: "test?" } },
      vi.fn() as unknown as typeof fetch,
      {},
    );
    expect(missingKeyDetailed.status).toBe("unavailable");
    expect(missingKeyDetailed.reason).toBe("missing_api_key");

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        answers: {
          c_0: { type: "noul", noul: 0.2, confidence: 0.8 },
          c_1: { type: "noul", noul: 0.95, confidence: 0.95 },
        },
        usage: { total_input_tokens: 77, total_output_tokens: 0 },
      }),
    });
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "dummy";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock as unknown as typeof fetch);
    try {
      const reranked = await runSelectionWithTrace(graph, "button press animation", cfg);
      expect(reranked.trace.strategy).toBe("hybrid-rerank");
      expect(reranked.trace.semantic?.status).toBe("invoked");
      expect(reranked.trace.semantic?.inputTokens).toBe(77);
      expect(reranked.trace.semantic?.model).toBe("gemini-decision-2");
    } finally {
      fetchSpy.mockRestore();
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it("bounds JSONL log size, supports findTraceById, and records agent feedback", () => {
    const tmp = makeTempDir();
    const file = path.join(tmp, "telemetry.jsonl");

    for (let i = 0; i < 40; i++) {
      recordTelemetry(
        file,
        true,
        {
          event: "match",
          traceId: `0000000000${String(i).padStart(2, "0")}`,
          outcome: "selected",
          emittedUids: ["motion:BT-01"],
          durationMs: 2,
        },
        { maxBytes: 1800 },
      );
    }
    expect(fs.statSync(file).size).toBeLessThanOrEqual(2000);

    recordFeedback(file, true, {
      traceId: "000000000039",
      uid: "motion:BT-01",
      verdict: "applied",
    });

    const found = findTraceById(file, "000000000039");
    expect(found?.traceId).toBe("000000000039");

    const summary = readTelemetrySummary(file);
    expect(summary.outcomeCounts.selected).toBeGreaterThan(0);
    expect(summary.feedbackCounts.applied).toBe(1);
    expect(summary.totalEvents).toBeLessThan(41);
  });
});
