import path from "node:path";
import { parseAllDocuments } from "yaml";
import { SourceProvenanceSchema, type GraphDiagnostic, type GraphNode } from "../schemas/graph.js";
import {
  extractKindFields,
  fileStem,
  resolveNodeApplicability,
  resolveNodeKind,
  resolveNodePriority,
  resolveNodeStatus,
  resolveNodeType,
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
  "signals",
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
  "deprecated",
  "items",
  "when",
  "then",
  "unless",
  "if",
  "else",
  "problem",
  "context",
  "solution",
  "outcome",
  "measure",
  "target",
  "window",
]);

function recordToNode(
  rec: Record<string, unknown>,
  ctx: ParserContext,
  fallbackIdx: number,
  diagnostics: GraphDiagnostic[],
): GraphNode {
  const domain = String(rec.domain ?? ctx.domain).trim() || ctx.domain;
  const rawName = String(rec.name ?? rec.slug ?? rec.id ?? `${fileStem(ctx.relPath)}-${fallbackIdx}`).trim();
  const slug = slugify(String(rec.slug ?? rawName));
  const id = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : undefined;
  const uid = `${domain}:${id ?? slug}`;
  const sourceParsed = rec.source
    ? SourceProvenanceSchema.safeParse(rec.source)
    : undefined;
  if (rec.source && !sourceParsed?.success) {
    diagnostics.push({
      code: "INVALID_SOURCE_PROVENANCE",
      severity: "warning",
      message: `Invalid source metadata in ${ctx.relPath}`,
      filePath: ctx.relPath,
      uid,
    });
  }

  return {
    uid,
    id,
    slug,
    name: rawName,
    domain,
    family: typeof rec.family === "string" ? slugify(rec.family) : fileStem(ctx.relPath),
    type: resolveNodeType(rec.type ?? "entry", ctx.relPath, diagnostics, "entry", uid),
    kind: resolveNodeKind(rec.kind ?? "principle", ctx.relPath, diagnostics, "principle", uid),
    priority: resolveNodePriority(rec.priority, ctx.relPath, diagnostics, "situational", uid),
    applicability: resolveNodeApplicability(rec.applicability, ctx.relPath, diagnostics, uid),
    status: resolveNodeStatus(rec.status, ctx.relPath, diagnostics, "active", uid, rec.deprecated),
    summary: String(rec.summary ?? rec.description ?? rawName).trim(),
    ...extractKindFields(rec),
    aliases: toStringArray(rec.aliases),
    signals: toStringArray(rec.signals),
    tags: toStringArray(rec.tags),
    facets: toFacetMap(rec.facets),
    scope: typeof rec.scope === "string" ? rec.scope.trim() : undefined,
    effect: typeof rec.effect === "string" ? rec.effect.trim() : undefined,
    fallback: typeof rec.fallback === "string" ? rec.fallback.trim() : undefined,
    minimums: toStringArray(rec.minimums),
    related: toStringArray(rec.related),
    conflicts: toStringArray(rec.conflicts),
    sameAs: toStringArray(rec.same_as ?? rec.sameAs),
    distinctFrom: toStringArray(rec.distinct_from ?? rec.distinctFrom),
    supersedes: toStringArray(rec.supersedes),
    dependsOn: toStringArray(rec.depends_on ?? rec.dependsOn),
    source: sourceParsed?.success ? sourceParsed.data : undefined,
    filePath: ctx.relPath,
    lineStart: 1,
    parser: "structured-data",
    extras: pickExtras(rec, KNOWN_KEYS),
  };
}

export const structuredDataParser: FormatParser = {
  name: "structured-data",

  canParse(ctx: ParserContext): boolean {
    return /\.(ya?ml|json)$/i.test(ctx.relPath);
  },

  parse(ctx: ParserContext): ParsedFileResult {
    const diagnostics: GraphDiagnostic[] = [];
    const nodes: GraphNode[] = [];

    let docs: unknown[] = [];
    try {
      if (ctx.relPath.toLowerCase().endsWith(".json")) {
        docs = [JSON.parse(ctx.content)];
      } else {
        docs = parseAllDocuments(ctx.content).map((doc) => {
          if (doc.errors.length > 0) {
            throw new Error(doc.errors.map((e) => e.message).join("; "));
          }
          return doc.toJSON();
        });
      }
    } catch (err) {
      diagnostics.push({
        code: "STRUCTURED_PARSE_ERROR",
        severity: "error",
        message: err instanceof Error ? err.message : String(err),
        filePath: ctx.relPath,
      });
      return { nodes, diagnostics };
    }

    let idx = 1;
    let domainMeta: ParsedFileResult["domainMeta"];

    for (const doc of docs) {
      if (!doc || typeof doc !== "object") continue;
      if (Array.isArray(doc)) {
        for (const item of doc) {
          if (item && typeof item === "object" && !Array.isArray(item)) {
            nodes.push(recordToNode(item as Record<string, unknown>, ctx, idx++, diagnostics));
          }
        }
        continue;
      }

      const obj = doc as Record<string, unknown>;
      const baseName = path.posix.basename(ctx.relPath).toLowerCase();
      if (
        (baseName === "domain.yaml" ||
          baseName === "domain.yml" ||
          baseName === "domain.json") &&
        !obj.entries &&
        !obj.nodes &&
        !obj.items
      ) {
        domainMeta = {
          id: String(obj.id ?? obj.domain ?? ctx.domain),
          title: String(obj.title ?? obj.name ?? ctx.domain),
          description: String(obj.description ?? ""),
          triggers: toStringArray(obj.triggers),
          negativeTriggers: toStringArray(obj.negative_triggers ?? obj.negativeTriggers),
          facets: toFacetMap(obj.facets),
          priorityScale: toStringArray(obj.priority_scale ?? obj.priorityScale).length
            ? toStringArray(obj.priority_scale ?? obj.priorityScale)
            : ["always", "situational", "niche"],
          fallbackScale:
            obj.fallback_scale || obj.fallbackScale || obj.fallback_classes
              ? toStringArray(obj.fallback_scale ?? obj.fallbackScale ?? obj.fallback_classes)
              : null,
          sourcePath: ctx.relPath,
        };
        continue;
      }

      const list = obj.entries ?? obj.nodes ?? obj.items;
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item && typeof item === "object" && !Array.isArray(item)) {
            nodes.push(recordToNode(item as Record<string, unknown>, ctx, idx++, diagnostics));
          }
        }
      } else if (obj.name || obj.slug || obj.id) {
        nodes.push(recordToNode(obj, ctx, idx++, diagnostics));
      }
    }

    return { domainMeta, nodes, diagnostics };
  },
};
