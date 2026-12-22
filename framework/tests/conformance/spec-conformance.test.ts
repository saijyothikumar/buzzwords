import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { formatMicroChecklistDetailed } from "../../src/checklist/formatter.js";
import { compileGraph } from "../../src/graph/compiler.js";
import { matchQuery } from "../../src/matcher/matcher.js";

const tempDirs: string[] = [];

function makeTempSources(files: Record<string, string>): { sourcesDir: string; indexDir: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-conf-"));
  tempDirs.push(dir);
  const sourcesDir = path.join(dir, "sources");
  const indexDir = path.join(dir, "index");
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(sourcesDir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  }
  return { sourcesDir, indexDir };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("spec conformance (Milestone B)", () => {
  it("§3.6 indexes per-kind fields (checklist items, rule unless, decision branches, case, metric) and renders them rich", () => {
    const { sourcesDir, indexDir } = makeTempSources({
      "backend/form-review.md": [
        "---",
        "name: form-review",
        "type: entry",
        "kind: checklist",
        "priority: always",
        "items:",
        "  - id: FR-01",
        '    check: "every input displays clear focus outline"',
        "    severity: blocker",
        "---",
      ].join("\n"),
      "backend/cache-rule.md": [
        "---",
        "name: cache-write",
        "type: entry",
        "kind: rule",
        "priority: always",
        'when: "a write modifies cached state"',
        'then: "invalidate cache entry"',
        'unless: "write-through keeps cache consistent"',
        'scope: "application layer"',
        "---",
      ].join("\n"),
      "backend/consistency.md": [
        "---",
        "name: consistency-choice",
        "type: entry",
        "kind: decision",
        "priority: situational",
        "if:",
        '  - "reads vastly outnumber writes"',
        "then:",
        '  - "use cache-aside with bounded TTL"',
        "else:",
        '  - "use strong consistency"',
        "---",
      ].join("\n"),
      "backend/n-plus-one.md": [
        "---",
        "name: n-plus-one-orm",
        "type: entry",
        "kind: case",
        "priority: situational",
        'problem: "list endpoint fires one query per row"',
        'context: "ORM lazy loading"',
        'solution: "eager load relations"',
        'outcome: "constant query count"',
        "---",
      ].join("\n"),
      "backend/latency-metric.md": [
        "---",
        "name: api-p95",
        "type: entry",
        "kind: metric",
        "priority: situational",
        'measure: "checkout endpoint p95"',
        'target: "<200ms"',
        'window: "15m rolling"',
        "---",
      ].join("\n"),
    });

    const { graph } = compileGraph({ sourcesDir, indexDir });
    const rule = graph.nodes.find((n) => n.name === "cache-write");
    expect(rule?.summary.toLowerCase()).toContain("unless");

    const checklistHit = matchQuery(graph, "clear focus outline");
    expect(checklistHit.matches.map((m) => m.node.name)).toContain("form-review");

    const rich = formatMicroChecklistDetailed(checklistHit, { detailLevel: "rich", maxTokens: 1000 });
    expect(rich.text).toContain("FR-01");
  });

  it("§19.3 resolves conflicts bidirectionally when a kind: decision node links both sides", () => {
    const { sourcesDir, indexDir } = makeTempSources({
      "backend/a.md": "---\nid: FV-01\nname: validate-on-blur\ntype: entry\nkind: rule\nconflicts: [validate-on-change]\nsummary: validate blur\n---\n",
      "backend/b.md": "---\nid: FV-02\nname: validate-on-change\ntype: entry\nkind: rule\nconflicts: [validate-on-blur]\nsummary: validate change\n---\n",
      "backend/decision.md": "---\nid: FV-03\nname: validation-timing\ntype: entry\nkind: decision\nrelated: [FV-01, FV-02]\nsummary: pick blur vs change\n---\n",
    });
    const { graph } = compileGraph({ sourcesDir, indexDir });
    expect(graph.diagnostics.filter((d) => d.code === "UNRESOLVED_CONFLICT")).toEqual([]);
  });

  it("§20 merges split-domain family table row + entry file without DUPLICATE_UID (entry file canonical)", () => {
    const { sourcesDir, indexDir } = makeTempSources({
      "backend/family.md": [
        "---",
        "name: validation-family",
        "type: family",
        "domain: backend",
        "---",
        "| ID | Name | Kind | Priority | Summary |",
        "|---|---|---|---|---|",
        "| FV-01 | validate-on-blur | rule | always | thin table summary |",
      ].join("\n"),
      "backend/validate-on-blur.md": [
        "---",
        "id: FV-01",
        "name: validate-on-blur",
        "type: entry",
        "kind: rule",
        "priority: always",
        "applicability: mandatory",
        "summary: rich canonical entry summary",
        "---",
      ].join("\n"),
    });
    const { graph } = compileGraph({ sourcesDir, indexDir });
    expect(graph.diagnostics.filter((d) => d.code === "DUPLICATE_UID")).toEqual([]);
    const fv01 = graph.nodes.find((n) => n.uid === "backend:FV-01");
    expect(fv01?.summary).toBe("rich canonical entry summary");
    expect(fv01?.family).toBe("validation-family");
  });

  it("maps deprecated: true frontmatter to status: deprecated and excludes it from matching", () => {
    const { sourcesDir, indexDir } = makeTempSources({
      "backend/old.md": "---\nid: OLD-1\nname: retired-rule\ntype: entry\nkind: rule\ndeprecated: true\nsummary: retired rule test\n---\n",
    });
    const { graph } = compileGraph({ sourcesDir, indexDir });
    expect(graph.nodes[0]?.status).toBe("deprecated");
    expect(matchQuery(graph, "OLD-1 retired rule").matches).toEqual([]);
  });

  it("emits INVALID_TYPE, INVALID_KIND, INVALID_PRIORITY, INVALID_APPLICABILITY diagnostics", () => {
    const { sourcesDir, indexDir } = makeTempSources({
      "backend/typo.md": "---\nid: TYP-1\nname: typo-node\ntype: entyr\nkind: rul\npriority: alwyas\napplicability: maybe\nsummary: typo test\n---\n",
    });
    const { graph } = compileGraph({ sourcesDir, indexDir });
    const codes = new Set(graph.diagnostics.map((d) => d.code));
    expect(codes.has("INVALID_TYPE")).toBe(true);
    expect(codes.has("INVALID_KIND")).toBe(true);
    expect(codes.has("INVALID_PRIORITY")).toBe(true);
    expect(codes.has("INVALID_APPLICABILITY")).toBe(true);
  });

  it("keeps explicit type: entry note with table as entry and matches exact domain.yaml basename only", () => {
    const { sourcesDir, indexDir } = makeTempSources({
      "backend/retry-policy.md": [
        "---",
        "name: retry-policy",
        "type: entry",
        "kind: rule",
        "summary: retry rules",
        "---",
        "| ID | Name | Summary |",
        "|---|---|---|",
        "| RT-01 | backoff | wait |",
      ].join("\n"),
      "security/cross-domain.yaml": [
        "items:",
        "  - id: CD-01",
        "    name: cross-item",
        "    summary: cross domain rule",
      ].join("\n"),
    });
    const { graph } = compileGraph({ sourcesDir, indexDir });
    expect(graph.nodes.find((n) => n.name === "retry-policy")?.type).toBe("entry");
    expect(graph.nodes.find((n) => n.id === "RT-01")).toBeUndefined();
    expect(graph.nodes.find((n) => n.id === "CD-01")).toBeDefined();
  });
});
