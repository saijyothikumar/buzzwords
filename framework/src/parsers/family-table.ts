import type { GraphDiagnostic, GraphNode } from "../schemas/graph.js";
import {
  extractFrontmatter,
  fileStem,
  firstHeading,
  resolveNodeApplicability,
  resolveNodeKind,
  resolveNodePriority,
  resolveNodeStatus,
  stripFencedCodeBlocks,
  pickExtras,
  slugify,
  toFacetMap,
  toStringArray,
  type FormatParser,
  type ParsedFileResult,
  type ParserContext,
} from "./types.js";

const FAMILY_KNOWN_KEYS = new Set([
  "name",
  "slug",
  "type",
  "kind",
  "priority",
  "applicability",
  "status",
  "domain",
  "aliases",
  "signals",
  "tags",
  "facets",
  "minimums",
  "related",
  "summary",
  "description",
]);

const ID_PATTERN = /^[A-Z]{2,6}-\d{1,4}$/;
const BULLET_ENTRY_RE =
  /^[-*]\s+(?:\[[ xX]\]\s+)?`([A-Z]{2,6}-\d{1,4})`\s*[—–-]\s*(.+)$/;

function parseTableRows(
  lines: string[],
  startLine: number,
): Array<{
  cells: Record<string, string>;
  extras: Record<string, string>;
  line: number;
}> {
  const rows: Array<{
    cells: Record<string, string>;
    extras: Record<string, string>;
    line: number;
  }> = [];

  for (let i = 0; i < lines.length - 1; i++) {
    const headerLine = lines[i] ?? "";
    const sepLine = lines[i + 1] ?? "";
    if (!headerLine.includes("|") || !/^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(sepLine)) {
      continue;
    }

    const headers = headerLine
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((h) => h.trim().toLowerCase());

    const hasIdCol = headers.some(
      (h) => h === "id" || h === "pattern id" || h.endsWith(" id"),
    );
    if (!hasIdCol) continue;

    let j = i + 2;
    while (j < lines.length) {
      const rowLine = lines[j] ?? "";
      if (!rowLine.trim().startsWith("|") && !rowLine.includes("|")) break;
      if (/^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(rowLine)) {
        j++;
        continue;
      }
      const values = rowLine
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((v) => v.trim());

      const cells: Record<string, string> = {};
      const extras: Record<string, string> = {};
      headers.forEach((h, idx) => {
        const val = (values[idx] ?? "").replace(/^`|`$/g, "").trim();
        if (["id", "pattern id", "name", "pattern", "kind", "priority", "tier", "summary", "description", "effect", "fallback", "status", "scope", "tags", "aliases"].includes(h)) {
          cells[h] = val;
        } else if (val) {
          extras[h] = val;
        }
      });

      const idVal = cells["id"] ?? cells["pattern id"] ?? "";
      if (idVal && ID_PATTERN.test(idVal)) {
        rows.push({ cells, extras, line: startLine + j });
      }
      j++;
    }
    i = j - 1;
  }

  return rows;
}

export const familyTableParser: FormatParser = {
  name: "family-table",

  canParse(ctx: ParserContext): boolean {
    if (!ctx.relPath.endsWith(".md")) return false;
    const { data, body } = extractFrontmatter(ctx.content);
    const explicitType = data.type !== undefined ? String(data.type).trim().toLowerCase() : "";
    if (explicitType && explicitType !== "family") return false;
    if (explicitType === "family") return true;
    const lines = stripFencedCodeBlocks(body).split("\n");
    if (parseTableRows(lines, 1).length > 0) return true;
    return lines.some((ln) => BULLET_ENTRY_RE.test(ln.trim()));
  },

  parse(ctx: ParserContext): ParsedFileResult {
    const diagnostics: GraphDiagnostic[] = [];
    const nodes: GraphNode[] = [];
    const fm = extractFrontmatter(ctx.content);

    if (fm.error) {
      diagnostics.push({
        code: "FRONTMATTER_PARSE_ERROR",
        severity: "warning",
        message: fm.error,
        filePath: ctx.relPath,
      });
    }

    const familySlug = slugify(
      String(fm.data.slug ?? fm.data.name ?? fileStem(ctx.relPath)),
    );
    const familyName = String(
      fm.data.name ?? firstHeading(fm.body) ?? familySlug,
    ).trim();
    const domain = String(fm.data.domain ?? ctx.domain).trim() || ctx.domain;
    const familyUid = `${domain}:${familySlug}`;
    const familyFacets = toFacetMap(fm.data.facets);
    const familyTags = toStringArray(fm.data.tags);
    const familyAliases = toStringArray(fm.data.aliases);
    const familyMinimums = toStringArray(fm.data.minimums);
    const familyRelated = toStringArray(fm.data.related);
    const familyStatus = resolveNodeStatus(fm.data.status, ctx.relPath, diagnostics, "active", familyUid, fm.data.deprecated);

    nodes.push({
      uid: familyUid,
      slug: familySlug,
      name: familyName,
      domain,
      family: familySlug,
      type: "family",
      kind: fm.data.kind ? resolveNodeKind(fm.data.kind, ctx.relPath, diagnostics, "checklist", familyUid) : "checklist",
      priority: resolveNodePriority(fm.data.priority ?? "always", ctx.relPath, diagnostics, "always", familyUid),
      applicability: resolveNodeApplicability(fm.data.applicability, ctx.relPath, diagnostics, familyUid),
      status: familyStatus,
      summary: String(fm.data.summary ?? fm.data.description ?? "").trim(),
      aliases: familyAliases,
      signals: toStringArray(fm.data.signals),
      tags: familyTags,
      facets: familyFacets,
      minimums: familyMinimums,
      related: familyRelated,
      conflicts: [],
      sameAs: [],
      distinctFrom: [],
      supersedes: [],
      dependsOn: [],
      filePath: ctx.relPath,
      lineStart: 1,
      parser: "family-table",
      extras: pickExtras(fm.data, FAMILY_KNOWN_KEYS),
    });

    const lines = stripFencedCodeBlocks(fm.body).split("\n");
    const seenIds = new Set<string>();

    for (const row of parseTableRows(lines, fm.bodyStartLine)) {
      const id = (row.cells["id"] ?? row.cells["pattern id"] ?? "").trim();
      if (!id) continue;
      if (seenIds.has(id)) {
        diagnostics.push({
          code: "DUPLICATE_TABLE_ID",
          severity: "warning",
          message: `Duplicate ID "${id}" in family table ${ctx.relPath} (line ${row.line})`,
          filePath: ctx.relPath,
          uid: `${domain}:${id}`,
        });
        continue;
      }
      seenIds.add(id);

      const rawName = (row.cells["name"] ?? row.cells["pattern"] ?? id).trim();
      const summary = (
        row.cells["summary"] ??
        row.cells["description"] ??
        row.cells["effect"] ??
        rawName
      ).trim();
      const slug = slugify(rawName === id ? id : rawName);
      const priority = resolveNodePriority(
        row.cells["priority"] ?? row.cells["tier"] ?? fm.data.priority,
        ctx.relPath,
        diagnostics,
        "situational",
        `${domain}:${id}`,
      );

      nodes.push({
        uid: `${domain}:${id}`,
        id,
        slug,
        name: rawName,
        domain,
        family: familySlug,
        type: "entry",
        kind: resolveNodeKind(row.cells["kind"] ?? "pattern", ctx.relPath, diagnostics, "pattern", `${domain}:${id}`),
        priority,
        status: row.cells["status"]
          ? resolveNodeStatus(row.cells["status"], ctx.relPath, diagnostics, familyStatus, `${domain}:${id}`)
          : familyStatus,
        summary,
        aliases: toStringArray(row.cells["aliases"]),
        signals: toStringArray(row.cells["signals"]),
        tags: toStringArray(row.cells["tags"]),
        facets: {},
        scope: row.cells["scope"] || undefined,
        effect: row.cells["effect"] || undefined,
        fallback: row.cells["fallback"] || undefined,
        minimums: [],
        related: [],
        conflicts: [],
        sameAs: [],
        distinctFrom: [],
        supersedes: [],
        dependsOn: [],
        filePath: ctx.relPath,
        lineStart: row.line,
        lineEnd: row.line,
        parser: "family-table",
        extras: row.extras,
      });
    }

    lines.forEach((line, idx) => {
      const match = line.trim().match(BULLET_ENTRY_RE);
      if (!match) return;
      const id = match[1] ?? "";
      const rest = (match[2] ?? "").trim();
      if (!id) return;
      if (seenIds.has(id)) {
        diagnostics.push({
          code: "DUPLICATE_TABLE_ID",
          severity: "warning",
          message: `Duplicate ID "${id}" in family table ${ctx.relPath} (line ${fm.bodyStartLine + idx})`,
          filePath: ctx.relPath,
          uid: `${domain}:${id}`,
        });
        return;
      }
      seenIds.add(id);

      const fallbackMatch = rest.match(/\b(F[0-5])\b/);
      const tierMatch = rest.match(/\b(always|situational|niche|core|rare)\b/i);
      const titlePart = (rest.split(";")[0] ?? rest).trim();
      const cleanSummary = rest
        .replace(/;\s*(always|situational|niche|core|rare)\b/gi, "")
        .replace(/;\s*F[0-5]\b\.?/g, "")
        .replace(/\s+\.$/, ".")
        .trim();

      nodes.push({
        uid: `${domain}:${id}`,
        id,
        slug: slugify(titlePart || id),
        name: titlePart || id,
        domain,
        family: familySlug,
        type: "entry",
        kind: "pattern",
        priority: resolveNodePriority(tierMatch?.[1] ?? fm.data.priority, ctx.relPath, diagnostics, "situational", `${domain}:${id}`),
        status: familyStatus,
        summary: cleanSummary || titlePart || id,
        aliases: [],
        signals: [],
        tags: [],
        facets: {},
        fallback: fallbackMatch?.[1],
        minimums: [],
        related: [],
        conflicts: [],
        sameAs: [],
        distinctFrom: [],
        supersedes: [],
        dependsOn: [],
        filePath: ctx.relPath,
        lineStart: fm.bodyStartLine + idx,
        lineEnd: fm.bodyStartLine + idx,
        parser: "family-table",
        extras: {},
      });
    });

    return { nodes, diagnostics };
  },
};
