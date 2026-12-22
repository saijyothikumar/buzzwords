import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMicroChecklist } from "../../src/checklist/formatter.js";
import { readNoulScore, callGeminiDecisions } from "../../src/decision/gemini-decision.js";
import { compileGraph, loadCompiledGraph } from "../../src/graph/compiler.js";
import { checkGeneralizability, stageHarvestCandidate } from "../../src/harvester/harvester.js";
import { handleHookEvent } from "../../src/hooks/handlers.js";
import { matchQuery } from "../../src/matcher/matcher.js";
import { runSelection } from "../../src/matcher/pipeline.js";
import { selectParser } from "../../src/parsers/registry.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";
import type { CompiledGraph, GraphNode } from "../../src/schemas/graph.js";

const tempDirs: string[] = [];

function makeTempDir(prefix = "bw-m1-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeNode(overrides: Partial<GraphNode> = {}): GraphNode {
  return {
    uid: "backend:BE-01",
    id: "BE-01",
    slug: "cache-invalidation",
    name: "Cache Invalidation",
    domain: "backend",
    type: "entry",
    kind: "rule",
    priority: "always",
    status: "active",
    summary: "Invalidate cached entries on write.",
    aliases: [],
    tags: [],
    facets: {},
    minimums: [],
    related: [],
    conflicts: [],
    sameAs: [],
    distinctFrom: [],
    supersedes: [],
    dependsOn: [],
    filePath: "backend/cache.md",
    lineStart: 1,
    parser: "frontmatter-node",
    extras: {},
    ...overrides,
  };
}

function makeGraph(nodes: GraphNode[], domainNegativeTriggers: string[] = []): CompiledGraph {
  return {
    meta: {
      graphSchemaVersion: "1.0.0",
      engineVersion: "0.2.0",
      sourceHash: "test",
      generatedAt: new Date().toISOString(),
      stats: {
        domains: 1,
        nodes: nodes.length,
        edges: 0,
        parked: nodes.filter((n) => n.status === "parked").length,
        diagnostics: 0,
        filesScanned: 1,
      },
    },
    domains: [
      {
        id: "motion",
        title: "Motion",
        description: "UI animation",
        triggers: ["motion", "animation"],
        negativeTriggers: domainNegativeTriggers,
        facets: {},
        priorityScale: ["always", "situational", "niche"],
        fallbackScale: null,
        sourcePath: "motion/domain.yaml",
      },
    ],
    nodes,
    edges: [],
    invertedIndex: {
      motion: ["motion:BT-01"],
      animation: ["motion:BT-01"],
      "x-1": ["motion:X-1"],
      "zero-jitter-fade": ["motion:ZF-01"],
    },
    diagnostics: [],
  };
}

function makeResolvedConfig(tmp: string, sourcesDir: string, extra: Record<string, unknown> = {}): ResolvedBuzzwordsConfig {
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
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("M1 harvester security & overwrite guards", () => {
  it.each(["../escape", "sub/dir", "sub\\dir", "CON", "nul", "bad.", ".hidden", "a b"])(
    "rejects unsafe candidate slug %j",
    (slug) => {
      const tmp = makeTempDir();
      const parkingDir = path.join(tmp, "parking");
      expect(() =>
        stageHarvestCandidate(
          {
            name: "safe rule",
            slug,
            domain: "backend",
            summary: "A reusable engineering rule summary.",
            rationale: "Applies across unrelated repositories.",
            generalizable: true,
          },
          {
            parkingDir,
            approvalMode: "mandatory",
            autoTriggerReviewerAgent: false,
            generalizabilityCheck: true,
          },
        ),
      ).toThrow();
      expect(fs.existsSync(path.join(tmp, "escape.yaml"))).toBe(false);
    },
  );

  it("refuses to silently overwrite an existing staged candidate", () => {
    const parkingDir = makeTempDir();
    const input = {
      name: "timeout-rule",
      slug: "timeout-rule",
      domain: "backend",
      summary: "Always bound outbound HTTP timeouts.",
      rationale: "Prevents hung workers everywhere.",
      generalizable: true,
    };
    const opts = {
      parkingDir,
      approvalMode: "mandatory" as const,
      autoTriggerReviewerAgent: false,
      generalizabilityCheck: true,
    };
    const first = stageHarvestCandidate(input, opts);
    expect(first.accepted).toBe(true);
    const second = stageHarvestCandidate(input, opts);
    expect(second.accepted).toBe(false);
    expect(second.nextAction.toLowerCase()).toContain("already exists");
  });

  it("enforces privacy screening even when generalizabilityCheck is false and scans all fields", () => {
    const parkingDir = makeTempDir();
    const secretInAlias = stageHarvestCandidate(
      {
        name: "clean-name",
        slug: "clean-name",
        domain: "backend",
        summary: "Clean reusable summary text.",
        rationale: "Clean reusable rationale text.",
        aliases: ["sk-1234567890abcdef12345"],
        tags: [],
        generalizable: false,
      },
      {
        parkingDir,
        approvalMode: "mandatory",
        autoTriggerReviewerAgent: false,
        generalizabilityCheck: false,
      },
    );
    expect(secretInAlias.accepted).toBe(false);
    expect(secretInAlias.leakCheck.reasons.join(" ")).toMatch(/secret/i);

    const pathCheck = checkGeneralizability({
      name: "clean-name",
      slug: "clean-name",
      domain: "backend",
      kind: "rule",
      priority: "situational",
      applicability: "recommended",
      summary: "Clean reusable summary text.",
      rationale: "Clean reusable rationale text.",
      aliases: [],
      tags: [],
      sourceUrl: "file:///Users/alice/private/doc.md",
      generalizable: true,
    });
    expect(pathCheck.passed).toBe(false);
  });
});

describe("M1 decision client safety & score validation", () => {
  it("refuses to send API key to untrusted custom endpoints", async () => {
    const fetchSpy = vi.fn();
    const res = await callGeminiDecisions(
      {
        enabled: true,
        model: "gemini-decision-2",
        apiBaseUrl: "https://evil.example.com/v1beta",
        apiKeyEnvVar: "GEMINI_API_KEY",
        confidenceThreshold: 0.7,
        timeoutMs: 500,
        useFor: { routing: true, reranking: true, generalizability: true },
      },
      "hello",
      { q: { type: "noul", instructions: "test?" } },
      fetchSpy as unknown as typeof fetch,
      { GEMINI_API_KEY: "super-secret" },
    );
    expect(res).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects out-of-range and non-finite noul scores", () => {
    expect(readNoulScore({ answers: { a: { type: "noul", noul: Number.NaN, confidence: 0.5 } } }, "a")).toBeNull();
    expect(readNoulScore({ answers: { a: { type: "noul", noul: 1.4, confidence: 0.5 } } }, "a")).toBeNull();
    expect(readNoulScore({ answers: { a: { type: "noul", noul: -0.1, confidence: 0.5 } } }, "a")).toBeNull();
    expect(readNoulScore({ answers: { a: { type: "noul", noul: Infinity, confidence: 0.5 } } }, "a")).toBeNull();
    expect(readNoulScore({ answers: { a: { type: "noul", noul: 0.8, confidence: 0.8 } } }, "a")).toEqual({
      probability: 0.8,
      confidence: 0.8,
    });
  });
});

describe("M1 matcher safety, exact-ID lookup & semantic negative triggers", () => {
  it("does not throw on inherited Object.prototype property names", () => {
    const graph = makeGraph([makeNode({ uid: "motion:BT-01", id: "BT-01", domain: "motion" })]);
    const res = matchQuery(graph, "constructor toString valueOf hasOwnProperty __proto__");
    expect(res.dormant).toBe(true);
    expect(res.matches).toEqual([]);
  });

  it("retrieves hyphenated canonical IDs and exact aliases without depending on tokenization", () => {
    const graph = makeGraph([
      makeNode({
        uid: "motion:X-1",
        id: "X-1",
        slug: "x-1",
        domain: "motion",
        name: "Press Feedback",
        summary: "Quick tactile press response.",
        aliases: ["zero-jitter-fade"],
      }),
    ]);
    const byId = matchQuery(graph, "review X-1");
    expect(byId.matches.map((m) => m.node.id)).toContain("X-1");
    const byAlias = matchQuery(graph, "apply zero-jitter-fade");
    expect(byAlias.matches.map((m) => m.node.id)).toContain("X-1");
  });

  it("prevents semantic routing from bypassing negative triggers", async () => {
    const tmp = makeTempDir();
    const graph = makeGraph(
      [makeNode({ uid: "motion:BT-01", id: "BT-01", domain: "motion", priority: "always" })],
      ["sql migration"],
    );
    const cfg = makeResolvedConfig(tmp, path.join(tmp, "sources"), {
      decision: {
        enabled: true,
        apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
        useFor: { routing: true, reranking: false, generalizability: false },
      },
    });
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "dummy";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        answers: {
          motion: { type: "noul", noul: 0.99, confidence: 0.99 },
        },
      }),
    } as Response);
    try {
      const res = await runSelection(graph, "Write a sql migration", cfg);
      expect(res.dormant).toBe(true);
      expect(res.matches).toEqual([]);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });
});

describe("M1 parser parking & status consistency", () => {
  it("isolates root-level parking/ files across all 4 parsers and flags invalid status", () => {
    const cases = [
      {
        relPath: "parking/table.md",
        content: "---\nname: Parked Table\nstatus: bogus\n---\n| ID | Name | Summary |\n|---|---|---|\n| PK-01 | Secret | Hidden |\n",
      },
      {
        relPath: "parking/node.md",
        content: "---\ntype: entry\nname: Parked Node\nstatus: bogus\nsummary: Hidden node\n---\nBody\n",
      },
      {
        relPath: "parking/rules.yaml",
        content: "entries:\n  - id: PK-02\n    name: Parked Rule\n    status: bogus\n    summary: Hidden rule\n",
      },
      {
        relPath: "parking/SKILL.md",
        content: "# Parked Skill\n- Some bullet note\n",
      },
    ];
    for (const c of cases) {
      const ctx = { filePath: `/fake/${c.relPath}`, relPath: c.relPath, domain: "parking", content: c.content };
      const parser = selectParser(ctx);
      expect(parser).not.toBeNull();
      const res = parser!.parse(ctx);
      expect(res.nodes.length).toBeGreaterThan(0);
      for (const n of res.nodes) {
        expect(n.status, `${c.relPath} -> ${n.uid}`).toBe("parked");
      }
      if (c.content.includes("status: bogus")) {
        expect(
          res.diagnostics.some((d) => d.code === "INVALID_STATUS"),
          `${c.relPath} should emit INVALID_STATUS`,
        ).toBe(true);
      }
    }
  });
});

describe("M1 graph cache freshness & corruption recovery", () => {
  it("returns null on corrupt graph.json and invalidates cache when parser overrides change", () => {
    const tmp = makeTempDir();
    const sourcesDir = path.join(tmp, "sources");
    const indexDir = path.join(tmp, "index");
    fs.mkdirSync(path.join(sourcesDir, "notes"), { recursive: true });
    fs.writeFileSync(path.join(sourcesDir, "notes", "a.md"), "# Note\n- item\n", "utf8");

    const first = compileGraph({ sourcesDir, indexDir });
    expect(first.skipped).toBe(false);

    const changedOverrides = compileGraph({
      sourcesDir,
      indexDir,
      overrides: [{ glob: "notes/*.md", parser: "frontmatter-node" }],
    });
    expect(changedOverrides.skipped).toBe(false);

    fs.writeFileSync(path.join(indexDir, "graph.json"), "{ not valid json", "utf8");
    expect(loadCompiledGraph(indexDir)).toBeNull();
  });
});

describe("M1 telemetry privacy & formatter budget", () => {
  it("does not persist raw prompt text in telemetry", async () => {
    const tmp = makeTempDir();
    const sourcesDir = path.join(tmp, "sources");
    fs.mkdirSync(path.join(sourcesDir, "motion"), { recursive: true });
    fs.writeFileSync(
      path.join(sourcesDir, "motion", "rules.md"),
      "---\ntype: entry\nid: BT-01\nname: Button Motion\nsummary: Crisp press response\n---\nBody\n",
      "utf8",
    );
    const cfg = makeResolvedConfig(tmp, sourcesDir, {
      telemetry: { enabled: true, logMisses: true },
    });
    await handleHookEvent(
      {
        event: "UserPromptSubmit",
        sessionId: "sess-1",
        cwd: tmp,
        prompt: "button motion SECRET_TOKEN_SHOULD_NOT_LOG xyzzy_private_name",
        raw: {},
      },
      cfg,
    );
    const rawTelemetry = fs.readFileSync(cfg.resolvedPaths.telemetryFile, "utf8");
    expect(rawTelemetry).not.toContain("SECRET_TOKEN_SHOULD_NOT_LOG");
    expect(rawTelemetry).not.toContain("xyzzy_private_name");
    expect(rawTelemetry).not.toContain("queryPreview");
  });

  it("does not blow past maxTokens with an oversized first item", () => {
    const longNode = makeNode({
      uid: "d:BIG-1",
      id: "BIG-1",
      domain: "d",
      summary: "x".repeat(400),
    });
    const out = formatMicroChecklist(
      {
        query: "big",
        tokens: ["big"],
        dormant: false,
        matches: [{ node: longNode, score: 5, reasons: ["token:big"] }],
        coveredDomains: ["d"],
        missingCategories: [],
        excluded: [],
        requiredMinimums: [],
      },
      { maxItems: 5, maxTokens: 40 },
    );
    expect(Math.ceil(out.length / 4)).toBeLessThanOrEqual(45);
  });
});
