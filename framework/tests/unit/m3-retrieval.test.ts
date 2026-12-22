import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { compileGraph } from "../../src/graph/compiler.js";
import { matchQuery } from "../../src/matcher/matcher.js";

const FIXTURE_SOURCES = path.resolve("tests/fixtures/sources");
const tempDirs: string[] = [];

function loadFixtureGraph() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-m3-"));
  tempDirs.push(dir);
  return compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir: path.join(dir, "index") }).graph;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("M3 retrieval precision & cross-domain handling", () => {
  it("does not activate unrelated nodes solely from a generic domain trigger", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(graph, "Build a paper form letter for the wedding venue");
    expect(res.dormant).toBe(true);
    expect(res.matches).toEqual([]);
  });

  it("still excludes motion domain on pure SQL migration requests", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(graph, "Write a sql migration to update database schema");
    const uids = res.matches.map((m) => m.node.uid);
    expect(uids).toContain("security:SEC-01");
    expect(uids).not.toContain("motion:BT-01");
    expect(uids).not.toContain("motion:BT-02");
  });

  it("allows strong node evidence in a cross-domain query to overcome a soft negative trigger", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(
      graph,
      "Add button press feedback for the status modal after running sql migration",
    );
    const uids = res.matches.map((m) => m.node.uid);
    expect(uids).toContain("security:SEC-01");
    expect(uids).toContain("motion:BT-02");
  });

  it("does not let priority/applicability bonuses invent relevance without node evidence", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(graph, "recommend a pasta recipe mentioning animation once", {
      minScore: 1,
    });
    expect(res.matches.some((m) => m.node.uid === "backend:BE-01")).toBe(false);
  });

  it("respects hard excludeDomains even when strong node evidence exists", () => {
    const graph = loadFixtureGraph();
    const res = matchQuery(graph, "Check BT-02 tactile press scale animation", {
      excludeDomains: ["motion"],
    });
    expect(res.matches.some((m) => m.node.domain === "motion")).toBe(false);
  });
});
