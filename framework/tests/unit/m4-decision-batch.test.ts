import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { compileGraph } from "../../src/graph/compiler.js";
import { runSelectionWithTrace } from "../../src/matcher/pipeline.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";

const FIXTURE_SOURCES = path.resolve("tests/fixtures/sources");
const tempDirs: string[] = [];

function makeConfig(tmp: string): ResolvedBuzzwordsConfig {
  const parsed = BuzzwordsConfigSchema.parse({
    configVersion: 1,
    decision: {
      enabled: true,
      apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
      confidenceThreshold: 0.7,
      useFor: { routing: true, reranking: false, generalizability: false },
    },
  });
  return {
    ...parsed,
    configPath: path.join(tmp, "buzzwords.config.yaml"),
    baseDir: tmp,
    resolvedPaths: {
      sourcesDir: FIXTURE_SOURCES,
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

describe("M4 single-pass batched entry scoring", () => {
  it("selects only individually relevant entries (not all always-priority nodes in a domain) and recomputes minimums", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-m4-"));
    tempDirs.push(tmp);
    const graph = compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir: path.join(tmp, "index") }).graph;
    const cfg = makeConfig(tmp);

    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "dummy";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        questions: Record<string, { instructions: string }>;
      };
      const answers: Record<string, { type: "noul"; noul: number; confidence: number }> = {};
      for (const [k, q] of Object.entries(body.questions)) {
        const hit = q.instructions.includes("magnetic-cursor-pull");
        answers[k] = { type: "noul", noul: hit ? 0.91 : 0.05, confidence: hit ? 0.91 : 0.95 };
      }
      return {
        ok: true,
        json: async () => ({
          answers,
          usage: { total_input_tokens: 702, total_output_tokens: 0 },
        }),
      } as Response;
    });

    try {
      const res = await runSelectionWithTrace(graph, "primary banner link drifts toward the pointer", cfg);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(res.match.matches.map((m) => m.node.uid)).toEqual(["motion:BT-03"]);
      expect(res.match.coveredDomains).toEqual(["motion"]);
      expect(res.match.requiredMinimums).toEqual(["BT-01"]);
      expect(res.trace.semantic?.status).toBe("invoked");
      expect(res.trace.semantic?.inputTokens).toBe(702);
      expect(res.trace.semantic?.changedTopSet).toBe(true);
    } finally {
      fetchSpy.mockRestore();
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
