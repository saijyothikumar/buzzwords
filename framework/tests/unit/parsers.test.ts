import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { selectParser } from "../../src/parsers/registry.js";

const FIXTURES = path.resolve("tests/fixtures/sources");

function makeCtx(relPath: string, domain: string) {
  const filePath = path.join(FIXTURES, relPath);
  return {
    filePath,
    relPath,
    domain,
    content: fs.readFileSync(filePath, "utf8"),
  };
}

describe("pluggable format parsers", () => {
  it("parses compact family-table markdown with inline bullets & custom columns", () => {
    const ctx = makeCtx("motion/patterns/buttons.md", "motion");
    const parser = selectParser(ctx);
    expect(parser?.name).toBe("family-table");
    const res = parser!.parse(ctx);
    const ids = res.nodes.map((n) => n.id).filter(Boolean);
    expect(ids).toEqual(expect.arrayContaining(["BT-01", "BT-02", "BT-03", "BT-04"]));
    const bt01 = res.nodes.find((n) => n.id === "BT-01");
    expect(bt01?.priority).toBe("always");
    expect(bt01?.fallback).toBe("F0");
    expect(bt01?.extras).toHaveProperty("custom note", "fixture-keep");
    const bt03 = res.nodes.find((n) => n.id === "BT-03");
    expect(bt03?.priority).toBe("niche");
  });

  it("parses frontmatter-node markdown and preserves vendor extras + provenance", () => {
    const ctx = makeCtx("backend/cache-invalidation.md", "backend");
    const parser = selectParser(ctx);
    expect(parser?.name).toBe("frontmatter-node");
    const res = parser!.parse(ctx);
    expect(res.nodes).toHaveLength(1);
    const node = res.nodes[0]!;
    expect(node.id).toBe("BE-01");
    expect(node.kind).toBe("rule");
    expect(node.summary).toContain("invalidate or update");
    expect(node.source?.license).toBe("MIT");
    expect(node.extras).toHaveProperty("custom_vendor_field", "preserved-in-extras");
  });

  it("parses structured YAML catalogs", () => {
    const ctx = makeCtx("security/rules.yaml", "security");
    const parser = selectParser(ctx);
    expect(parser?.name).toBe("structured-data");
    const res = parser!.parse(ctx);
    expect(res.nodes.map((n) => n.id)).toEqual(["SEC-01", "SEC-02"]);
  });

  it("falls back to generic-markdown cleanly without losing headings", () => {
    const ctx = makeCtx("notes/SKILL.md", "notes");
    const parser = selectParser(ctx);
    expect(parser?.name).toBe("generic-markdown");
    const res = parser!.parse(ctx);
    expect(res.nodes[0]?.status).toBe("experimental");
    expect(res.nodes[0]?.extras).toHaveProperty("headings");
    expect(res.diagnostics.some((d) => d.code === "FALLBACK_PARSER_USED")).toBe(true);
  });
});
