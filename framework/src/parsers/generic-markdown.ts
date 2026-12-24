import type { GraphDiagnostic, GraphNode } from "../schemas/graph.js";
import {
  extractFrontmatter,
  fileStem,
  firstHeading,
  resolveNodeStatus,
  slugify,
  stripFencedCodeBlocks,
  toStringArray,
  type FormatParser,
  type ParsedFileResult,
  type ParserContext,
} from "./types.js";

export const genericMarkdownParser: FormatParser = {
  name: "generic-markdown",

  canParse(ctx: ParserContext): boolean {
    return /\.(md|markdown|txt)$/i.test(ctx.relPath);
  },

  parse(ctx: ParserContext): ParsedFileResult {
    const diagnostics: GraphDiagnostic[] = [];
    const fm = extractFrontmatter(ctx.content);
    const title = String(fm.data.name ?? firstHeading(fm.body) ?? fileStem(ctx.relPath)).trim();
    const slug = slugify(title);
    const uid = `${ctx.domain}:${slug}`;
    const status = resolveNodeStatus(fm.data.status, ctx.relPath, diagnostics, "experimental", uid);
    const unfenced = stripFencedCodeBlocks(fm.body);
    const headings = unfenced
      .split("\n")
      .filter((ln) => /^#{2,3}\s+/.test(ln))
      .map((ln) => ln.replace(/^#{2,3}\s+/, "").trim());

    const bullets = unfenced
      .split("\n")
      .filter((ln) => /^[-*]\s+\S+/.test(ln.trim()))
      .map((ln) => ln.trim().replace(/^[-*]\s+/, ""))
      .slice(0, 20);

    const summary =
      typeof fm.data.description === "string"
        ? fm.data.description.trim()
        : bullets[0]?.slice(0, 200) ?? title;

    const node: GraphNode = {
      uid,
      slug,
      name: title,
      domain: ctx.domain,
      type: fileStem(ctx.relPath).toUpperCase() === "SKILL" ? "entrypoint" : "entry",
      kind: "principle",
      priority: "situational",
      status,
      summary,
      aliases: toStringArray(fm.data.aliases),
      signals: toStringArray(fm.data.signals),
      tags: toStringArray(fm.data.tags),
      facets: {},
      minimums: [],
      related: [],
      conflicts: [],
      sameAs: [],
      distinctFrom: [],
      supersedes: [],
      dependsOn: [],
      filePath: ctx.relPath,
      lineStart: 1,
      parser: "generic-markdown",
      extras: {
        ...fm.data,
        headings,
        bulletCount: bullets.length,
      },
    };

    diagnostics.push({
      code: "FALLBACK_PARSER_USED",
      severity: "info",
      message: `Parsed with generic-markdown fallback (status: experimental): ${ctx.relPath}`,
      filePath: ctx.relPath,
      uid: node.uid,
    });

    return { nodes: [node], diagnostics };
  },
};
