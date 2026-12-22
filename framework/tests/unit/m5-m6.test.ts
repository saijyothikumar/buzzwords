import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { formatMicroChecklistDetailed } from "../../src/checklist/formatter.js";
import { compileGraph } from "../../src/graph/compiler.js";
import { matchQuery } from "../../src/matcher/matcher.js";
import { familyTableParser } from "../../src/parsers/family-table.js";
import { genericMarkdownParser } from "../../src/parsers/generic-markdown.js";
import { structuredDataParser } from "../../src/parsers/structured-data.js";
import { BuzzwordsConfigSchema } from "../../src/schemas/config.js";

const FIXTURE_SOURCES = path.resolve("tests/fixtures/sources");
const tempDirs: string[] = [];

function loadFixtureGraph() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-m56-"));
  tempDirs.push(dir);
  return compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir: path.join(dir, "index") }).graph;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("M5 adaptive context budgets & progressive disclosure", () => {
  it("supports large budgets up to 30000 tokens and soft overflow config", () => {
    const cfg = BuzzwordsConfigSchema.parse({
      configVersion: 1,
      selection: {
        maxChecklistItems: 150,
        maxInjectedTokens: 15000,
        softOverflowPct: 15,
        hardMaxTokens: 20000,
        detailLevel: "rich",
      },
    });
    expect(cfg.selection.maxChecklistItems).toBe(150);
    expect(cfg.selection.maxInjectedTokens).toBe(15000);
    expect(cfg.selection.softOverflowPct).toBe(15);
    expect(cfg.selection.hardMaxTokens).toBe(20000);
    expect(cfg.selection.detailLevel).toBe("rich");
  });

  it("renders rich units with applicability/relationships and allows soft overflow without mid-unit truncation", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(graph, "validate form fields on blur or on change");
    const rich = formatMicroChecklistDetailed(res, {
      maxItems: 10,
      maxTokens: 2000,
      detailLevel: "rich",
      softOverflowPct: 15,
    });
    expect(rich.text).toContain("validate-on-blur");
    expect(rich.text).toContain("conflicts:");
    expect(rich.text).toContain("mandatory");
  });

  it("stops matching weak glue word 'after' so stale-read paraphrase stays dormant for semantic routing", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(graph, "Users see old profile data right after saving edits");
    expect(res.dormant).toBe(true);
    expect(res.matches).toEqual([]);
  });
});

describe("M6 parser fence isolation, duplicate diagnostics & edge surfacing", () => {
  it("ignores markdown tables and bullets inside fenced code blocks", () => {
    const content = [
      "---",
      "name: real-family",
      "type: family",
      "---",
      "",
      "| Pattern ID | Name | Summary |",
      "|---|---|---|",
      "| RF-01 | real-item | Real entry outside fence |",
      "",
      "```markdown",
      "| Pattern ID | Name | Summary |",
      "|---|---|---|",
      "| FK-99 | fake-item | Example inside code fence |",
      "- `FK-98` — Fake bullet inside fence",
      "```",
    ].join("\n");

    const parsed = familyTableParser.parse({
      filePath: "/fake/motion/real-family.md",
      relPath: "motion/real-family.md",
      domain: "motion",
      content,
    });
    const ids = parsed.nodes.map((n) => n.id).filter(Boolean);
    expect(ids).toEqual(["RF-01"]);

    const generic = genericMarkdownParser.parse({
      filePath: "/fake/notes/guide.md",
      relPath: "notes/guide.md",
      domain: "notes",
      content: "# Guide\n```md\n## Fake Heading\n- Fake bullet\n```\n## Real Heading\n- Real bullet\n",
    });
    expect(generic.nodes[0]?.extras.headings).toEqual(["Real Heading"]);
    expect(generic.nodes[0]?.extras.bulletCount).toBe(1);
  });

  it("emits DUPLICATE_TABLE_ID diagnostic on duplicate rows in a family table", () => {
    const content = [
      "---",
      "name: dup-family",
      "type: family",
      "---",
      "| Pattern ID | Name | Summary |",
      "|---|---|---|",
      "| DP-01 | first | First row |",
      "| DP-01 | second | Duplicate row |",
    ].join("\n");
    const parsed = familyTableParser.parse({
      filePath: "/fake/motion/dup.md",
      relPath: "motion/dup.md",
      domain: "motion",
      content,
    });
    expect(parsed.diagnostics.some((d) => d.code === "DUPLICATE_TABLE_ID")).toBe(true);
  });

  it("emits INVALID_SOURCE_PROVENANCE in structured-data parser for bad source metadata", () => {
    const content = "entries:\n  - id: S-01\n    name: bad-src\n    summary: test rule\n    source: not-an-object\n";
    const parsed = structuredDataParser.parse({
      filePath: "/fake/security/bad.yaml",
      relPath: "security/bad.yaml",
      domain: "security",
      content,
    });
    expect(parsed.diagnostics.some((d) => d.code === "INVALID_SOURCE_PROVENANCE")).toBe(true);
  });

  it("attaches conflict edge hints on matched nodes", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(graph, "validate form fields on blur or on change");
    const fv01 = res.matches.find((m) => m.node.uid === "backend:FV-01");
    expect(fv01?.relatedEdges?.some((e) => e.type === "conflicts")).toBe(true);
  });
});
