import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { compileGraph } from "../../src/graph/compiler.js";
import { rankCandidates } from "../../src/matcher/rankers.js";
import {
  extractClauses,
  isClauseNegatedForTerms,
  isMetaReferenceQuery,
  phraseProximityScore,
  tokenizeOrdered,
} from "../../src/matcher/tokenize.js";

describe("v0.5 M2 tokenizer and rankers", () => {
  it("preserves negation words, positions, and clause boundaries", () => {
    const clauses = extractClauses("We are not modifying any SQL queries, just renaming a README heading");
    expect(clauses.length).toBeGreaterThanOrEqual(2);
    expect(isClauseNegatedForTerms(clauses, ["sql", "queries"])).toBe(true);
    expect(isClauseNegatedForTerms(clauses, ["readme", "heading"])).toBe(false);
  });

  it("detects quoted meta-references vs. active engineering prompts", () => {
    expect(isMetaReferenceQuery("What does the phrase 'RPT-05' mean in our docs index?", "rpt-05")).toBe(true);
    expect(isMetaReferenceQuery("Apply RPT-05 to our monthly revenue report", "rpt-05")).toBe(false);
  });

  it("scores ordered phrase proximity higher than scattered noise", () => {
    const q = tokenizeOrdered("old results replace new filter");
    expect(phraseProximityScore(q, "old results replace new filter")).toBeGreaterThan(1);
    expect(phraseProximityScore(q, "unrelated pasta recipe garlic")).toBe(0);
  });

  it("deduplicates exact signal/alias matches in BM25F and native-idf and ranks FE-04 #1 for short symptom", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-m2-"));
    try {
      const { graph } = compileGraph({
        sourcesDir: path.resolve("tests/fixtures/eval/seed-corpus"),
        indexDir: path.join(tmp, "index"),
      });
      for (const ranker of ["native-idf", "bm25f"] as const) {
        const ranked = rankCandidates(graph, "old results replace new filter", { ranker });
        expect(ranked[0]?.node.uid).toBe("frontend:FE-04");
        // Verify single observation did not double-count exact alias/signal words
        const exactCheck = rankCandidates(graph, "FE-01", { ranker });
        expect(exactCheck[0]?.node.uid).toBe("frontend:FE-01");
        expect(exactCheck[0]?.evidence.exactId).toBe(true);
        expect(exactCheck[0]?.reasons.filter((r) => r === "term:fe-01").length).toBe(0);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
