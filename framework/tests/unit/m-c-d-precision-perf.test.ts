import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { formatMicroChecklistDetailed } from "../../src/checklist/formatter.js";
import { compileGraph } from "../../src/graph/compiler.js";
import { matchQuery } from "../../src/matcher/matcher.js";
import { BuzzwordsConfigSchema } from "../../src/schemas/config.js";

const FIXTURE_SOURCES = path.resolve("tests/fixtures/sources");
const tempDirs: string[] = [];

function loadFixtureGraph() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-mcd-"));
  tempDirs.push(dir);
  return compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir: path.join(dir, "index") }).graph;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("Milestone C precision & budget truth", () => {
  it("does not return all backend nodes for bare domain word 'backend'", () => {
    const graph = loadFixtureGraph();
    expect(matchQuery(graph, "backend").matches).toEqual([]);
  });

  it("does not leak niche BT-03 on generic 'button' query", () => {
    const graph = loadFixtureGraph();
    expect(matchQuery(graph, "button").matches.map((m) => m.node.uid)).not.toContain("motion:BT-03");
  });

  it("does not match BT-02 or promote BT-01 on 'the identity provider times out'", () => {
    const graph = loadFixtureGraph();
    const uids = matchQuery(graph, "the identity provider times out").matches.map((m) => m.node.uid);
    expect(uids).toContain("security:SEC-02");
    expect(uids).not.toContain("motion:BT-02");
    expect(uids).not.toContain("motion:BT-01");
  });

  it("reports emittedUids matching visible checkboxes after final truncation", () => {
    const graph = loadFixtureGraph();
    const big = matchQuery(graph, "button press animation cache invalidation parameterized sql");
    const fmt = formatMicroChecklistDetailed(big, { maxItems: 10, maxTokens: 300, hardMaxTokens: 80 });
    const visible = (fmt.text.match(/- \[ \] `/g) ?? []).length;
    expect(fmt.emittedUids.length).toBe(visible);
    expect(fmt.text).not.toContain("Missing/uncovered terms");
  });

  it("rejects hardMaxTokens smaller than maxInjectedTokens", () => {
    expect(() =>
      BuzzwordsConfigSchema.parse({
        configVersion: 1,
        selection: { maxInjectedTokens: 500, hardMaxTokens: 200 },
      }),
    ).toThrow();
  });
});
