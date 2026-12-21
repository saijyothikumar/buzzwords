import { SourceProvenanceSchema, type GraphDiagnostic, type GraphNode } from "../schemas/graph.js";
import {
  extractFrontmatter,
  fileStem,
  firstHeading,
  normalizeApplicability,
  normalizeKind,
  normalizePriority,
  normalizeStatus,
  normalizeType,
  pickExtras,
  slugify,
  toFacetMap,
  toStringArray,
  type FormatParser,
  type ParsedFileResult,
  type ParserContext,
} from "./types.js";

const KNOWN_KEYS = new Set([
  "name",
  "slug",
  "id",
  "domain",
  "family",
  "type",
  "kind",
  "priority",
  "applicability",
  "status",
  "summary",
  "description",
  "aliases",
  "tags",
  "facets",
  "scope",
  "effect",
  "fallback",
  "minimums",
  "related",
  "conflicts",
  "same_as",
  "sameAs",
  "distinct_from",
  "distinctFrom",
  "supersedes",
  "depends_on",
  "dependsOn",
  "source",
  "triggers",
  "negative_triggers",
  "negativeTriggers",
  "priority_scale",
  "fallback_classes",
  "fallback_scale",
]);

function deriveSummary(
  data: Record<string, unknown>,
  body: string,
  fallbackName: string,
): string {
  if (typeof data.summary === "string" && data.summary.trim()) return data.summary.trim();
  if (typeof data.description === "string" && data.description.trim()) {
    return data.description.trim();
  }
  if (typeof data.when === "string" && typeof data.then === "string") {
    return `When ${data.when.trim()} -> ${data.then.trim()}`;
  }
  if (typeof data.problem === "string" && typeof data.solution === "string") {
    return `${data.problem.trim()} -> ${data.solution.trim()}`;
  }
  if (Array.isArray(data.items) && data.items.length > 0) {
    return `Checklist (${data.items.length} items)`;
  }
  const firstPara = body
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("#") && !l.startsWith("|") && !l.startsWith("```"));
  return firstPara ? firstPara.slice(0, 200) : fallbackName;
}

export const frontmatterNodeParser: FormatParser = {
  name: "frontmatter-node",

  canParse(ctx: ParserContext): boolean {
    if (!ctx.relPath.endsWith(".md")) return false;
    const fm = extractFrontmatter(ctx.content);
    if (!fm.hasFrontmatter) return false;
    return Boolean(fm.data.type || fm.data.kind || fm.data.slug || fm.data.id);
  },

  parse(ctx: ParserContext): ParsedFileResult {
    const diagnostics: GraphDiagnostic[] = [];
    const fm = extractFrontmatter(ctx.content);
    if (fm.error) {
      diagnostics.push({
        code: "FRONTMATTER_PARSE_ERROR",
        severity: "warning",
        message: fm.error,
        filePath: ctx.relPath,
      });
    }

    const d = fm.data;
    const domain = String(d.domain ?? ctx.domain).trim() || ctx.domain;
    const slug = slugify(String(d.slug ?? d.name ?? fileStem(ctx.relPath)));
    const name = String(d.name ?? firstHeading(fm.body) ?? slug).trim();
    const id = typeof d.id === "string" && d.id.trim() ? d.id.trim() : undefined;
    const uid = `${domain}:${id ?? slug}`;
    const type = normalizeType(d.type ?? "entry");
    const rawStatus = ctx.relPath.toLowerCase().includes("/parking/")
      ? "parked"
      : d.status;

    const sourceParsed = d.source
      ? SourceProvenanceSchema.safeParse(d.source)
      : undefined;
    if (d.source && !sourceParsed?.success) {
      diagnostics.push({
        code: "INVALID_SOURCE_PROVENANCE",
        severity: "warning",
        message: `Invalid source metadata in ${ctx.relPath}`,
        filePath: ctx.relPath,
        uid,
      });
    }

    const node: GraphNode = {
      uid,
      id,
      slug,
      name,
      domain,
      family: typeof d.family === "string" ? slugify(d.family) : undefined,
      type,
      kind: normalizeKind(d.kind ?? "principle"),
      priority: normalizePriority(d.priority),
      applicability: normalizeApplicability(d.applicability),
      status: normalizeStatus(rawStatus),
      summary: deriveSummary(d, fm.body, name),
      aliases: toStringArray(d.aliases),
      tags: toStringArray(d.tags),
      facets: toFacetMap(d.facets),
      scope: typeof d.scope === "string" ? d.scope.trim() : undefined,
      effect: typeof d.effect === "string" ? d.effect.trim() : undefined,
      fallback: typeof d.fallback === "string" ? d.fallback.trim() : undefined,
      minimums: toStringArray(d.minimums),
      related: toStringArray(d.related),
      conflicts: toStringArray(d.conflicts),
      sameAs: toStringArray(d.same_as ?? d.sameAs),
      distinctFrom: toStringArray(d.distinct_from ?? d.distinctFrom),
      supersedes: toStringArray(d.supersedes),
      dependsOn: toStringArray(d.depends_on ?? d.dependsOn),
      source: sourceParsed?.success ? sourceParsed.data : undefined,
      filePath: ctx.relPath,
      lineStart: 1,
      parser: "frontmatter-node",
      extras: pickExtras(d, KNOWN_KEYS),
    };

    const result: ParsedFileResult = { nodes: [node], diagnostics };
    if (type === "entrypoint") {
      result.domainMeta = {
        id: domain,
        title: name,
        description: node.summary,
        triggers: toStringArray(d.triggers),
        negativeTriggers: toStringArray(d.negative_triggers ?? d.negativeTriggers),
        facets: node.facets,
        priorityScale: toStringArray(d.priority_scale).length
          ? toStringArray(d.priority_scale)
          : ["always", "situational", "niche"],
        fallbackScale:
          d.fallback_classes || d.fallback_scale
            ? toStringArray(d.fallback_classes ?? d.fallback_scale)
            : null,
        sourcePath: ctx.relPath,
      };
    }

    return result;
  },
};
