import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { selectParser, type ParserOverride } from "../parsers/registry.js";
import { slugify } from "../parsers/types.js";
import {
  CompiledGraphSchema,
  ENGINE_VERSION,
  GRAPH_SCHEMA_VERSION,
  type CompiledGraph,
  type DomainMeta,
  type EdgeType,
  type GraphDiagnostic,
  type GraphEdge,
  type GraphMeta,
  type GraphNode,
} from "../schemas/graph.js";

const SUPPORTED_EXT = /\.(md|markdown|ya?ml|json|txt)$/i;
const IGNORE_DIRS = new Set(["node_modules", ".git", ".state", "dist"]);
const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "into", "when", "then", "else", "use",
  "using", "used", "your", "our", "all", "any", "can", "will", "should",
  "must", "may", "one", "two", "more", "than", "also", "only", "each",
  "after", "before", "on", "in", "of", "to", "at", "by", "as", "or", "is",
  "be", "if", "it", "no", "so", "up", "an", "do", "right", "just", "very",
  "still", "even", "such", "both", "over", "under", "between", "within",
  "without", "about", "every", "some", "many", "much", "make", "keep",
  "stay", "need", "want", "see", "old", "new",
]);

function walkFiles(dir: string, root: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== ".gitkeep") continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      walkFiles(abs, root, out);
    } else if (entry.isFile() && SUPPORTED_EXT.test(entry.name)) {
      out.push(abs);
    }
  }
  return out;
}

function inferDomain(relPath: string): string {
  const parts = relPath.replace(/\\/g, "/").split("/");
  if (parts.length <= 1) return "general";
  return slugify(parts[0] ?? "general");
}

export function tokenizeText(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return [...new Set(tokens)];
}

function atomicWriteFile(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, content, "utf8");
  fs.renameSync(tmpPath, filePath);
}

export function computeSourceHash(
  sourcesDir: string,
  files: string[],
  overrides: ParserOverride[] = [],
): string {
  const hash = crypto.createHash("sha256");
  hash.update(`schema:${GRAPH_SCHEMA_VERSION}\nengine:${ENGINE_VERSION}\n`);
  const sortedOverrides = [...overrides]
    .map((o) => `${o.glob}=>${o.parser}`)
    .sort();
  hash.update(`overrides:${JSON.stringify(sortedOverrides)}\n`);
  const sorted = [...files].sort();
  for (const abs of sorted) {
    const rel = path.relative(sourcesDir, abs).replace(/\\/g, "/");
    hash.update(`FILE:${rel}\n`);
    hash.update(fs.readFileSync(abs));
    hash.update("\n");
  }
  return hash.digest("hex");
}

function resolveTargetUid(
  rawRef: string,
  sourceNode: GraphNode,
  byUid: Map<string, GraphNode>,
  byIdOrSlug: Map<string, GraphNode[]>,
): string | null {
  const ref = rawRef.trim();
  if (!ref) return null;
  if (byUid.has(ref)) return ref;
  const sameDomainUid = `${sourceNode.domain}:${ref}`;
  if (byUid.has(sameDomainUid)) return sameDomainUid;
  const sameDomainSlug = `${sourceNode.domain}:${slugify(ref)}`;
  if (byUid.has(sameDomainSlug)) return sameDomainSlug;

  const candidates = byIdOrSlug.get(ref.toLowerCase()) ?? byIdOrSlug.get(slugify(ref));
  if (candidates && candidates.length === 1 && candidates[0]) {
    return candidates[0].uid;
  }
  if (candidates && candidates.length > 1) {
    const local = candidates.find((c) => c.domain === sourceNode.domain);
    return local ? local.uid : candidates[0]!.uid;
  }
  return null;
}

function buildInvertedIndex(nodes: GraphNode[]): Record<string, string[]> {
  const idx = new Map<string, Set<string>>();
  const add = (token: string, uid: string) => {
    const key = token.trim().toLowerCase();
    if (!key || key.length < 2 || STOP_WORDS.has(key)) return;
    let set = idx.get(key);
    if (!set) {
      set = new Set();
      idx.set(key, set);
    }
    set.add(uid);
  };

  for (const node of nodes) {
    add(node.slug, node.uid);
    add(node.domain, node.uid);
    if (node.id) add(node.id, node.uid);
    if (node.family) add(node.family, node.uid);
    for (const t of tokenizeText(node.name)) add(t, node.uid);
    for (const t of tokenizeText(node.summary)) add(t, node.uid);
    for (const a of node.aliases) {
      add(a, node.uid);
      for (const t of tokenizeText(a)) add(t, node.uid);
    }
    for (const tag of node.tags) {
      add(tag, node.uid);
      for (const t of tokenizeText(tag)) add(t, node.uid);
    }
    for (const [facetKey, vals] of Object.entries(node.facets)) {
      add(facetKey, node.uid);
      for (const v of vals) {
        add(v, node.uid);
        add(`${facetKey}:${v}`, node.uid);
      }
    }
  }

  const out: Record<string, string[]> = {};
  for (const [k, set] of [...idx.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    out[k] = [...set].sort();
  }
  return out;
}

export interface CompileOptions {
  sourcesDir: string;
  indexDir: string;
  overrides?: ParserOverride[];
  force?: boolean;
  write?: boolean;
}

export interface CompileResult {
  graph: CompiledGraph;
  skipped: boolean;
  writtenFiles: string[];
}

export function loadCompiledGraph(indexDir: string): CompiledGraph | null {
  const graphPath = path.join(indexDir, "graph.json");
  if (!fs.existsSync(graphPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(graphPath, "utf8"));
    const parsed = CompiledGraphSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function compileGraph(options: CompileOptions): CompileResult {
  const { sourcesDir, indexDir, overrides = [], force = false, write = true } = options;
  const diagnostics: GraphDiagnostic[] = [];
  const files = walkFiles(sourcesDir, sourcesDir);
  const sourceExists = fs.existsSync(sourcesDir);

  if (!sourceExists) {
    diagnostics.push({
      code: "NO_SOURCES_DIR",
      severity: "info",
      message: `Sources directory does not exist yet: ${sourcesDir} (compiled empty graph).`,
    });
  }

  const sourceHash = computeSourceHash(sourcesDir, files, overrides);
  const metaPath = path.join(indexDir, "meta.json");
  const graphPath = path.join(indexDir, "graph.json");

  if (!force && fs.existsSync(metaPath) && fs.existsSync(graphPath)) {
    try {
      const existingMeta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as GraphMeta;
      if (
        existingMeta.sourceHash === sourceHash &&
        existingMeta.graphSchemaVersion === GRAPH_SCHEMA_VERSION &&
        existingMeta.engineVersion === ENGINE_VERSION
      ) {
        const cached = loadCompiledGraph(indexDir);
        if (cached && cached.meta.sourceHash === sourceHash) {
          return { graph: cached, skipped: true, writtenFiles: [] };
        }
      }
    } catch {
      // Rebuild on corrupt cache metadata
    }
  }

  const domainMap = new Map<string, DomainMeta>();
  const nodes: GraphNode[] = [];
  const seenUids = new Set<string>();

  for (const abs of files.sort()) {
    const relPath = path.relative(sourcesDir, abs).replace(/\\/g, "/");
    const content = fs.readFileSync(abs, "utf8");
    const domain = inferDomain(relPath);
    const ctx = { filePath: abs, relPath, domain, content };

    if (!domainMap.has(domain)) {
      domainMap.set(domain, {
        id: domain,
        title: domain,
        description: "",
        triggers: [domain],
        negativeTriggers: [],
        facets: {},
        priorityScale: ["always", "situational", "niche"],
        fallbackScale: null,
        sourcePath: relPath,
      });
    }

    const parser = selectParser(ctx, overrides);
    if (!parser) {
      diagnostics.push({
        code: "NO_PARSER_MATCH",
        severity: "warning",
        message: `No parser matched file: ${relPath}`,
        filePath: relPath,
      });
      continue;
    }

    const parsed = parser.parse(ctx);
    diagnostics.push(...parsed.diagnostics);

    if (parsed.domainMeta) {
      const domId = parsed.domainMeta.id ?? domain;
      const existing = domainMap.get(domId);
      domainMap.set(domId, {
        id: domId,
        title: parsed.domainMeta.title ?? existing?.title ?? domId,
        description: parsed.domainMeta.description ?? existing?.description ?? "",
        triggers:
          parsed.domainMeta.triggers && parsed.domainMeta.triggers.length > 0
            ? parsed.domainMeta.triggers
            : existing?.triggers ?? [domId],
        negativeTriggers: parsed.domainMeta.negativeTriggers ?? existing?.negativeTriggers ?? [],
        facets: { ...(existing?.facets ?? {}), ...(parsed.domainMeta.facets ?? {}) },
        priorityScale:
          parsed.domainMeta.priorityScale ?? existing?.priorityScale ?? ["always", "situational", "niche"],
        fallbackScale:
          parsed.domainMeta.fallbackScale !== undefined
            ? parsed.domainMeta.fallbackScale
            : existing?.fallbackScale ?? null,
        sourcePath: parsed.domainMeta.sourcePath ?? existing?.sourcePath ?? relPath,
      });
    }

    for (const node of parsed.nodes) {
      if (seenUids.has(node.uid)) {
        diagnostics.push({
          code: "DUPLICATE_UID",
          severity: "error",
          message: `Duplicate node UID "${node.uid}" in ${relPath}`,
          filePath: relPath,
          uid: node.uid,
        });
        continue;
      }
      seenUids.add(node.uid);
      nodes.push(node);

      // Ensure domain exists even if frontmatter overrode folder domain
      if (!domainMap.has(node.domain)) {
        domainMap.set(node.domain, {
          id: node.domain,
          title: node.domain,
          description: "",
          triggers: [node.domain],
          negativeTriggers: [],
          facets: {},
          priorityScale: ["always", "situational", "niche"],
          fallbackScale: null,
          sourcePath: relPath,
        });
      }

      if (node.status === "parked") {
        diagnostics.push({
          code: "PARKED_NODE",
          severity: "info",
          message: `Node "${node.uid}" is parked (excluded from matcher selection).`,
          filePath: node.filePath,
          uid: node.uid,
        });
      }
    }
  }

  // Build lookup indexes for edge resolution & alias collision checks
  const byUid = new Map<string, GraphNode>();
  const byIdOrSlug = new Map<string, GraphNode[]>();
  const aliasOwners = new Map<string, string[]>();

  for (const node of nodes) {
    byUid.set(node.uid, node);
    for (const key of [node.id?.toLowerCase(), node.slug.toLowerCase()]) {
      if (!key) continue;
      const list = byIdOrSlug.get(key) ?? [];
      list.push(node);
      byIdOrSlug.set(key, list);
    }
    for (const alias of node.aliases) {
      const k = alias.trim().toLowerCase();
      if (!k) continue;
      const owners = aliasOwners.get(k) ?? [];
      owners.push(node.uid);
      aliasOwners.set(k, owners);
    }
  }

  for (const [alias, owners] of aliasOwners.entries()) {
    if (owners.length > 1) {
      diagnostics.push({
        code: "ALIAS_COLLISION",
        severity: "warning",
        message: `Alias "${alias}" shared by multiple nodes: ${owners.join(", ")}`,
      });
    }
  }

  const edges: GraphEdge[] = [];
  const edgeKeys = new Set<string>();
  const pushEdge = (from: string, to: string, type: EdgeType) => {
    const key = `${from}|${type}|${to}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ from, to, type });
  };

  const linkFields: Array<{ field: keyof GraphNode; edgeType: EdgeType }> = [
    { field: "related", edgeType: "related" },
    { field: "dependsOn", edgeType: "depends-on" },
    { field: "conflicts", edgeType: "conflicts" },
    { field: "sameAs", edgeType: "same-as" },
    { field: "distinctFrom", edgeType: "distinct-from" },
    { field: "supersedes", edgeType: "supersedes" },
  ];

  for (const node of nodes) {
    if (node.family && node.type !== "family") {
      const famUid = resolveTargetUid(node.family, node, byUid, byIdOrSlug);
      if (famUid && famUid !== node.uid) {
        pushEdge(node.uid, famUid, "belongs-to");
      }
    }
    for (const minRef of node.minimums) {
      const target = resolveTargetUid(minRef, node, byUid, byIdOrSlug);
      if (target) {
        pushEdge(target, node.uid, "minimum-of");
      } else {
        diagnostics.push({
          code: "BROKEN_EDGE",
          severity: "warning",
          message: `Unresolved minimum "${minRef}" on "${node.uid}"`,
          filePath: node.filePath,
          uid: node.uid,
        });
      }
    }
    for (const { field, edgeType } of linkFields) {
      const refs = node[field] as string[];
      for (const ref of refs) {
        const target = resolveTargetUid(ref, node, byUid, byIdOrSlug);
        if (target) {
          pushEdge(node.uid, target, edgeType);
        } else {
          diagnostics.push({
            code: "BROKEN_EDGE",
            severity: "warning",
            message: `Unresolved ${edgeType} target "${ref}" on "${node.uid}"`,
            filePath: node.filePath,
            uid: node.uid,
          });
        }
      }
    }
    if (node.conflicts.length > 0) {
      const hasDecision = node.related.some((r) => {
        const t = resolveTargetUid(r, node, byUid, byIdOrSlug);
        return t ? byUid.get(t)?.kind === "decision" : false;
      });
      if (!hasDecision) {
        diagnostics.push({
          code: "UNRESOLVED_CONFLICT",
          severity: "warning",
          message: `Conflict(s) on "${node.uid}" (${node.conflicts.join(", ")}) lack a linked decision node.`,
          filePath: node.filePath,
          uid: node.uid,
        });
      }
    }
  }

  const domains = [...domainMap.values()].sort((a, b) => a.id.localeCompare(b.id));
  const sortedNodes = [...nodes].sort((a, b) => a.uid.localeCompare(b.uid));
  const sortedEdges = [...edges].sort((a, b) =>
    `${a.from}|${a.type}|${a.to}`.localeCompare(`${b.from}|${b.type}|${b.to}`),
  );
  const invertedIndex = buildInvertedIndex(sortedNodes);

  const meta: GraphMeta = {
    graphSchemaVersion: GRAPH_SCHEMA_VERSION,
    engineVersion: ENGINE_VERSION,
    sourceHash,
    generatedAt: new Date().toISOString(),
    stats: {
      domains: domains.length,
      nodes: sortedNodes.length,
      edges: sortedEdges.length,
      parked: sortedNodes.filter((n) => n.status === "parked").length,
      diagnostics: diagnostics.length,
      filesScanned: files.length,
    },
  };

  const graph: CompiledGraph = {
    meta,
    domains,
    nodes: sortedNodes,
    edges: sortedEdges,
    invertedIndex,
    diagnostics,
  };

  const validated = CompiledGraphSchema.safeParse(graph);
  if (!validated.success) {
    throw new Error(`Compiled graph failed schema validation: ${validated.error.message}`);
  }

  const writtenFiles: string[] = [];
  if (write) {
    atomicWriteFile(graphPath, JSON.stringify(validated.data, null, 2) + "\n");
    atomicWriteFile(metaPath, JSON.stringify(validated.data.meta, null, 2) + "\n");
    writtenFiles.push(graphPath, metaPath);
  }

  return { graph: validated.data, skipped: false, writtenFiles };
}
