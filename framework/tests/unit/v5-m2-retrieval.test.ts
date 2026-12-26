import { describe, expect, it } from "vitest";
import { formatMicroChecklistDetailed } from "../../src/checklist/formatter.js";
import { computeSourceHash } from "../../src/graph/compiler.js";
import { rankCandidates } from "../../src/matcher/rankers.js";
import { isClauseNegatedForTerms, isMetaReferenceQuery, phraseProximityScore, tokenizeOrdered } from "../../src/matcher/tokenize.js";
import type { CompiledGraph, GraphNode } from "../../src/schemas/graph.js";
import { ENGINE_VERSION, GRAPH_SCHEMA_VERSION } from "../../src/schemas/graph.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function makeNode(uid: string, name: string, summary: string, extra: Partial<GraphNode> = {}): GraphNode {
  return {
    uid,
    id: uid.split(":")[1] ?? uid,
    slug: name,
    domain: uid.split(":")[0] ?? "d",
    name,
    type: "entry",
    kind: "rule",
    priority: "always",
    status: "active",
    summary,
    aliases: [],
    tags: [],
    signals: [],
    facets: {},
    filePath: `${uid.replace(":", "/")}.md`,
    ...extra,
  } as GraphNode;
}

function makeGraph(nodes: GraphNode[], hash: string): CompiledGraph {
  return {
    meta: {
      graphSchemaVersion: GRAPH_SCHEMA_VERSION,
      engineVersion: ENGINE_VERSION,
      sourceHash: hash,
      generatedAt: "2026-12-26T00:00:00Z",
      stats: { domains: 1, nodes: nodes.length, edges: 0, parked: 0, diagnostics: 0 },
    },
    domains: [{ id: "d", name: "d", triggers: [], negativeTriggers: [] }],
    nodes,
    edges: [],
    parked: [],
    diagnostics: [],
    invertedIndex: {},
  } as unknown as CompiledGraph;
}

describe("v0.5.1 M2 retrieval, delivery & compiler fixes", () => {
  it("indexes short tech tokens like C# consistently across small (1) and large (70) corpora", () => {
    const target = makeNode("d:CS-01", "csharp-async", "Prefer async Task over blocking waits in C# services");
    const fillers = Array.from({ length: 69 }, (_, i) =>
      makeNode(`d:FL-${i}`, `filler-${i}`, `Generic unrelated guideline number ${i} about gardening`),
    );

    const small = rankCandidates(makeGraph([target], "small-cs"), "C# async deadlock", { ranker: "bm25f" });
    const large = rankCandidates(makeGraph([target, ...fillers], "large-cs"), "C# async deadlock", { ranker: "bm25f" });

    expect(small.some((c) => c.node.uid === "d:CS-01")).toBe(true);
    expect(large.some((c) => c.node.uid === "d:CS-01")).toBe(true);

    const smallCsOnly = rankCandidates(makeGraph([target], "small-cs-only"), "C#", { ranker: "bm25f" });
    const largeCsOnly = rankCandidates(makeGraph([target, ...fillers], "large-cs-only"), "C#", { ranker: "bm25f" });
    expect(smallCsOnly).toHaveLength(1);
    expect(largeCsOnly).toHaveLength(1);
  });

  it("recognizes remove/delete/drop only in meta context and avoids hyphen self-negation & duplicate-pos phrase hits", () => {
    expect(isMetaReferenceQuery("Can we remove 'DB-01' from the docs index?", "db-01")).toBe(true);
    expect(isMetaReferenceQuery("Remove redundant calls and follow 'DB-01'", "db-01")).toBe(false);
    expect(isClauseNegatedForTerms(["add skip-link on main page"], ["skip-link", "link"])).toBe(false);
    expect(isClauseNegatedForTerms(["do not modify sql queries"], ["sql", "queries"])).toBe(true);

    const q = tokenizeOrdered("cursor note from unrelated paragraph then cursor pagination keyset query");
    expect(phraseProximityScore(q, "cursor pagination", 4)).toBeGreaterThan(0);
    // Single occurrence of "state" must NOT satisfy duplicate phrase "state state"
    expect(phraseProximityScore(tokenizeOrdered("update state quickly"), "state state", 4)).toBe(0);
    // Asymmetric tight window must still be found
    expect(phraseProximityScore(tokenizeOrdered("beta alpha gamma x x x x x beta"), "alpha beta gamma", 6)).toBeGreaterThan(0);
  });

  it("emits when/then in rich format and omits undelivered minimums", () => {
    const node = makeNode("d:R-01", "idempotent-retry", "Use idempotency keys for retries", {
      when: "retrying non-idempotent POST requests",
      then: "attach a client-generated Idempotency-Key header",
    });
    const out = formatMicroChecklistDetailed(
      {
        query: "R-01",
        tokens: ["r-01"],
        missingCategories: [],
        matches: [{ node, score: 5, reasons: ["exact-id:R-01"] }],
        excluded: [],
        coveredDomains: ["d"],
        requiredMinimums: ["d:MISSING-MIN"],
        entryMinimums: { "d:R-01": ["d:MISSING-MIN"] },
        dormant: false,
      },
      { detailLevel: "rich", maxTokens: 450, maxItems: 6 },
    );
    expect(out.text).toContain("when: retrying non-idempotent POST requests");
    expect(out.text).toContain("then: attach a client-generated Idempotency-Key header");
    expect(out.text).not.toContain("Family minimums: d:MISSING-MIN");
    expect(out.deliveredMinimums).toEqual([]);
  });

  it("preserves override declaration order in computeSourceHash", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-m2-ov-"));
    try {
      const f = path.join(tmp, "a.md");
      fs.writeFileSync(f, "# hi\n", "utf8");
      const h1 = computeSourceHash(tmp, [f], [
        { glob: "**/*.md", parser: "frontmatter-node" },
        { glob: "a.md", parser: "structured-data" },
      ]);
      const h2 = computeSourceHash(tmp, [f], [
        { glob: "a.md", parser: "structured-data" },
        { glob: "**/*.md", parser: "frontmatter-node" },
      ]);
      expect(h1).not.toBe(h2);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
