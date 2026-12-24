import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { compileGraph, tokenizeText } from "../../src/graph/compiler.js";
import { matchQuery } from "../../src/matcher/matcher.js";
import { frontmatterNodeParser } from "../../src/parsers/frontmatter-node.js";
import { extractKindFields, toStringArray } from "../../src/parsers/types.js";

const tempDirs: string[] = [];
function makeTmp(prefix = "bw-m3-v4-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("v0.4.0 Milestone 3 lean unified knowledge model", () => {
  it("normalizes string arrays safely without coercing objects and dedupes case-insensitively", () => {
    expect(toStringArray("Stale Cache, outdated cache, stale cache,  ")).toEqual([
      "Stale Cache",
      "outdated cache",
    ]);
    expect(toStringArray(["read, modify, write", "read-modify-write", { bad: 1 }, 42, "  "])).toEqual([
      "read, modify, write",
      "read-modify-write",
    ]);
  });

  it("preserves commas inside decision branch statements", () => {
    const fields = extractKindFields({
      if: ["Payload is large, volatile, and tenant-scoped"],
      then: ["Use cursor pagination, include a tiebreaker, and keep filters stable"],
      else: "Use offset pagination, bounded to small pages",
    });
    expect(fields.branches?.if).toEqual(["Payload is large, volatile, and tenant-scoped"]);
    expect(fields.branches?.then).toEqual(["Use cursor pagination, include a tiebreaker, and keep filters stable"]);
    expect(fields.branches?.else).toEqual(["Use offset pagination, bounded to small pages"]);
  });

  it("preserves technical punctuation in tokenizeText", () => {
    const tokens = tokenizeText("Migrate from C++ and C# on .NET to Node.js, RxJS, @angular/core over HTTP/2");
    expect(tokens).toContain("c++");
    expect(tokens).toContain("c#");
    expect(tokens).toContain(".net");
    expect(tokens).toContain("node.js");
    expect(tokens).toContain("rxjs");
    expect(tokens).toContain("@angular/core");
    expect(tokens).toContain("http/2");
  });

  it("indexes signals separately from aliases and does not let a signal unlock a niche exact-match gate", () => {
    const root = makeTmp();
    const sourcesDir = path.join(root, "sources");
    fs.mkdirSync(path.join(sourcesDir, "performance"), { recursive: true });
    fs.writeFileSync(
      path.join(sourcesDir, "performance", "perf-01.md"),
      [
        "---",
        "id: PERF-01",
        "slug: request-deduplication",
        "name: Request deduplication",
        "type: entry",
        "kind: pattern",
        "priority: situational",
        "status: active",
        "summary: Share equivalent concurrent read requests.",
        "aliases: [request coalescing, in-flight sharing]",
        'signals: "same endpoint called repeatedly, duplicate network calls"',
        "facets:",
        "  technologies: [angular, typescript]",
        "  concerns: [performance, reliability]",
        "  intents: [debug, implement]",
        "---",
        "Share in-flight safe GETs.",
      ].join("\n"),
    );
    fs.writeFileSync(
      path.join(sourcesDir, "performance", "perf-niche.md"),
      [
        "---",
        "id: PERF-99",
        "slug: niche-coalescing",
        "name: Niche HTTP/2 stream prioritization",
        "type: entry",
        "kind: pattern",
        "priority: niche",
        "status: active",
        "summary: Specialized frame priority tuning.",
        'signals: "duplicate network calls"',
        "---",
        "Only for explicit HTTP/2 tuning.",
      ].join("\n"),
    );

    const parsed = frontmatterNodeParser.parse({
      filePath: path.join(sourcesDir, "performance", "perf-01.md"),
      relPath: "performance/perf-01.md",
      domain: "performance",
      content: fs.readFileSync(path.join(sourcesDir, "performance", "perf-01.md"), "utf8"),
    });
    expect(parsed.nodes[0]?.signals).toEqual([
      "same endpoint called repeatedly",
      "duplicate network calls",
    ]);

    const { graph } = compileGraph({ sourcesDir, indexDir: path.join(root, "index") });
    const viaSignal = matchQuery(graph, "same endpoint called repeatedly");
    expect(viaSignal.matches.map((m) => m.node.uid)).toContain("performance:PERF-01");
    expect(viaSignal.matches.map((m) => m.node.uid)).not.toContain("performance:PERF-99");

    const viaFacet = matchQuery(graph, "slow report", {
      facets: { technologies: ["angular"], intents: ["debug"] },
    });
    expect(viaFacet.matches.map((m) => m.node.uid)).toContain("performance:PERF-01");
  });

  it("emits AMBIGUOUS_REFERENCE instead of silently picking the first cross-domain match", () => {
    const root = makeTmp();
    const sourcesDir = path.join(root, "sources");
    fs.mkdirSync(path.join(sourcesDir, "api"), { recursive: true });
    fs.mkdirSync(path.join(sourcesDir, "security"), { recursive: true });
    fs.mkdirSync(path.join(sourcesDir, "frontend"), { recursive: true });

    fs.writeFileSync(
      path.join(sourcesDir, "api", "validation.md"),
      "---\nslug: validation\nname: DTO Validation\ntype: entry\nkind: rule\nsummary: Validate request payloads.\n---\n",
    );
    fs.writeFileSync(
      path.join(sourcesDir, "security", "validation.md"),
      "---\nslug: validation\nname: Input Validation\ntype: entry\nkind: rule\nsummary: Enforce trust boundaries.\n---\n",
    );
    fs.writeFileSync(
      path.join(sourcesDir, "frontend", "form.md"),
      "---\nslug: form\nname: Form\ntype: entry\nkind: pattern\nsummary: Form handling.\nrelated: [validation]\n---\n",
    );

    const { graph } = compileGraph({ sourcesDir, indexDir: path.join(root, "index") });
    expect(graph.diagnostics.some((d) => d.code === "AMBIGUOUS_REFERENCE")).toBe(true);
    expect(graph.edges.filter((e) => e.from === "frontend:form" && e.type === "related")).toEqual([]);
  });
});
