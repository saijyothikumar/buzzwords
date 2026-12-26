import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { selectParser, type ParserOverride } from "../parsers/registry.js";
import { slugify } from "../parsers/types.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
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
const IGNORE_FILES = new Set(["pack.manifest.json", "version.lock.json"]);
const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "into", "when", "then", "else", "use",
  "using", "used", "your", "our", "all", "any", "can", "will", "should",
  "must", "may", "one", "two", "more", "than", "also", "only", "each",
  "after", "before", "on", "in", "of", "to", "at", "by", "as", "or", "is",
  "be", "if", "it", "no", "so", "up", "an", "do", "right", "just", "very",
  "still", "even", "such", "both", "over", "under", "between", "within",
  "without", "about", "every", "some", "many", "much", "make", "keep",
  "stay", "need", "want", "see", "old", "new", "out", "off", "own", "per",
  "via", "who", "how", "why", "its", "get", "set", "let", "put", "try",
  "now", "few", "yet", "nor", "too",
  "fix", "change", "changed", "changes", "add", "added", "show", "shows",
  "does", "dont", "work", "works", "same", "different", "always", "never",
  "instead", "across", "while", "where", "which", "their", "there", "other",
  "another", "rather", "until", "again", "after", "since", "because",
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
    } else if (entry.isFile() && SUPPORTED_EXT.test(entry.name) && !IGNORE_FILES.has(entry.name.toLowerCase())) {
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

const TECH_TOKEN_RE =
  /@[a-z0-9_-]+\/[a-z0-9_.-]+|\.[a-z][a-z0-9_-]+|[a-z][a-z0-9_-]*(?:\+\+|#)|[a-z0-9][a-z0-9_-]*(?:[./][a-z0-9][a-z0-9_-]*)+/gi;

export function tokenizeText(text: string): string[] {
  const raw = text.toLowerCase();
  const out = new Set<string>();
  const techMatches = raw.match(TECH_TOKEN_RE);
  if (techMatches) {
    for (const tm of techMatches) {
      const clean = tm.replace(/[.,;:!?]+$/, "");
      if (clean.length >= 2 && !STOP_WORDS.has(clean)) out.add(clean);
    }
  }
  const chunks = raw.split(/[^a-z0-9-]+/).filter(Boolean);
  for (const chunk of chunks) {
    const clean = chunk.replace(/^-+|-+$/g, "");
    if (!clean) continue;
    if (clean.includes("-")) {
      if (clean.length >= 3 && !STOP_WORDS.has(clean)) out.add(clean);
      for (const part of clean.split("-")) {
        if (part.length >= 3 && !STOP_WORDS.has(part)) out.add(part);
      }
    } else if (clean.length >= 3 && !STOP_WORDS.has(clean)) {
      out.add(clean);
    }
  }
  return [...out];
}

export function computeCheapFingerprint(
  sourcesDir: string,
  files: string[],
  overrides: ParserOverride[] = [],
): string {
  const hash = crypto.createHash("sha256");
  hash.update(`schema:${GRAPH_SCHEMA_VERSION}\nengine:${ENGINE_VERSION}\n`);
  // Preserve override declaration order (first-match semantics)
  const orderedOverrides = overrides.map((o) => `${o.glob}=>${o.parser}`);
  hash.update(`overrides:${JSON.stringify(orderedOverrides)}\n`);
  for (const abs of [...files].sort()) {
    const rel = path.relative(sourcesDir, abs).replace(/\\/g, "/");
    try {
      const st = fs.statSync(abs);
      hash.update(`${rel}|${st.size}|${st.mtimeMs}|${st.ctimeMs}|${st.ino}\n`);
    } catch {
      hash.update(`${rel}|missing\n`);
    }
  }
  return hash.digest("hex");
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
  // Preserve override declaration order (first-match semantics)
  const orderedOverrides = overrides.map((o) => `${o.glob}=>${o.parser}`);
  hash.update(`overrides:${JSON.stringify(orderedOverrides)}\n`);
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
): { uid: string | null; ambiguous?: string[] } {
  const ref = rawRef.trim();
  if (!ref) return { uid: null };
  if (byUid.has(ref)) return { uid: ref };
  const sameDomainUid = `${sourceNode.domain}:${ref}`;
  if (byUid.has(sameDomainUid)) return { uid: sameDomainUid };
  const sameDomainSlug = `${sourceNode.domain}:${slugify(ref)}`;
  if (byUid.has(sameDomainSlug)) return { uid: sameDomainSlug };

  const candidates = byIdOrSlug.get(ref.toLowerCase()) ?? byIdOrSlug.get(slugify(ref));
  if (candidates && candidates.length === 1 && candidates[0]) {
    return { uid: candidates[0].uid };
  }
  if (candidates && candidates.length > 1) {
    const local = candidates.find((c) => c.domain === sourceNode.domain);
    if (local) return { uid: local.uid };
    return { uid: null, ambiguous: candidates.map((c) => c.uid) };
  }
  return { uid: null };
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
    if (node.id) add(node.id, node.uid);
    if (node.type === "family" && node.family) add(node.family, node.uid);
    for (const t of tokenizeText(node.name)) add(t, node.uid);
    for (const t of tokenizeText(node.summary)) add(t, node.uid);
    for (const a of node.aliases) {
      add(a, node.uid);
      for (const t of tokenizeText(a)) add(t, node.uid);
    }
    for (const sig of node.signals ?? []) {
      for (const t of tokenizeText(sig)) add(t, node.uid);
    }
    for (const tag of node.tags) {
      add(tag, node.uid);
      for (const t of tokenizeText(tag)) add(t, node.uid);
    }
    for (const [facetKey, vals] of Object.entries(node.facets)) {
      if (node.type === "family") add(facetKey, node.uid);
      for (const v of vals) {
        if (node.type === "family") add(v, node.uid);
        add(`${facetKey.toLowerCase()}:${v.toLowerCase()}`, node.uid);
      }
    }
    for (const item of node.items ?? []) {
      if (item.id) add(item.id, node.uid);
      for (const t of tokenizeText(item.check)) add(t, node.uid);
    }
    for (const field of [node.when, node.then, node.unless, node.problem, node.context, node.solution, node.outcome, node.measure, node.target]) {
      if (field) for (const t of tokenizeText(field)) add(t, node.uid);
    }
    if (node.branches) {
      for (const line of [...node.branches.if, ...node.branches.then, ...node.branches.else]) {
        for (const t of tokenizeText(line)) add(t, node.uid);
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
  packSourcesDirs?: string[];
  projectSourcesDir?: string;
  indexDir: string;
  overrides?: ParserOverride[];
  force?: boolean;
  write?: boolean;
  fastCheck?: boolean;
}

export interface CompileResult {
  graph: CompiledGraph;
  skipped: boolean;
  writtenFiles: string[];
}

const loadedGraphCache = new Map<string, { mtimeMs: number; ctimeMs: number; size: number; graph: CompiledGraph }>();

export function loadCompiledGraph(indexDir: string): CompiledGraph | null {
  const graphPath = path.join(indexDir, "graph.json");
  if (!fs.existsSync(graphPath)) return null;
  try {
    const st = fs.statSync(graphPath);
    const cached = loadedGraphCache.get(graphPath);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.ctimeMs === st.ctimeMs && cached.size === st.size) {
      return cached.graph;
    }
    const raw = JSON.parse(fs.readFileSync(graphPath, "utf8"));
    const parsed = CompiledGraphSchema.safeParse(raw);
    if (!parsed.success) {
      loadedGraphCache.delete(graphPath);
      return null;
    }
    if (loadedGraphCache.size >= 4) {
      const oldest = loadedGraphCache.keys().next().value;
      if (oldest !== undefined) loadedGraphCache.delete(oldest);
    }
    loadedGraphCache.set(graphPath, { mtimeMs: st.mtimeMs, ctimeMs: st.ctimeMs, size: st.size, graph: parsed.data });
    return parsed.data;
  } catch {
    loadedGraphCache.delete(graphPath);
    return null;
  }
}

export function compileGraph(options: CompileOptions): CompileResult {
  const {
    sourcesDir,
    packSourcesDirs = [],
    projectSourcesDir,
    indexDir,
    overrides = [],
    force = false,
    write = true,
    fastCheck = false,
  } = options;
  const diagnostics: GraphDiagnostic[] = [];
  const pluginFiles = walkFiles(sourcesDir, sourcesDir);
  const packLayers = packSourcesDirs.map((dir) => ({
    dir,
    files: walkFiles(dir, dir),
  }));
  const projectFiles = projectSourcesDir ? walkFiles(projectSourcesDir, projectSourcesDir) : [];
  const sourceExists = fs.existsSync(sourcesDir);

  if (!sourceExists && packLayers.every((l) => l.files.length === 0)) {
    diagnostics.push({
      code: "NO_SOURCES_DIR",
      severity: "info",
      message: `Sources directory does not exist yet: ${sourcesDir} (compiled empty graph).`,
    });
  }

  const pluginEntries = pluginFiles
    .map((abs) => ({ abs, relPath: path.relative(sourcesDir, abs).replace(/\\/g, "/"), layer: "plugin" as const }))
    .sort((a, b) => a.relPath.localeCompare(b.relPath));
  const packEntries = packLayers.flatMap((l) =>
    l.files
      .map((abs) => ({ abs, relPath: path.relative(l.dir, abs).replace(/\\/g, "/"), layer: "plugin" as const }))
      .sort((a, b) => a.relPath.localeCompare(b.relPath)),
  );
  const projectEntries = projectFiles
    .map((abs) => ({ abs, relPath: path.relative(projectSourcesDir!, abs).replace(/\\/g, "/"), layer: "project" as const }))
    .sort((a, b) => a.relPath.localeCompare(b.relPath));

  const projectRelPaths = new Set(projectEntries.map((e) => e.relPath));
  const seenBasePaths = new Set<string>();
  const orderedEntries: Array<{ abs: string; relPath: string; layer: "plugin" | "project" }> = [];
  for (const entry of [...pluginEntries, ...packEntries]) {
    if (projectRelPaths.has(entry.relPath)) {
      diagnostics.push({
        code: "SHADOWED_BY_PROJECT",
        severity: "info",
        message: `Project overlay replaces plugin file: ${entry.relPath}`,
        filePath: entry.relPath,
      });
      continue;
    }
    // Keep unique relPaths cleanly (later layer wins on collision)
    if (seenBasePaths.has(entry.relPath)) {
      const idx = orderedEntries.findIndex((e) => e.relPath === entry.relPath);
      if (idx !== -1) orderedEntries.splice(idx, 1);
    }
    seenBasePaths.add(entry.relPath);
    orderedEntries.push(entry);
  }
  orderedEntries.push(...projectEntries);

  const baseCheap = computeCheapFingerprint(sourcesDir, pluginFiles, overrides);
  const packsCheap = packLayers
    .map((l) => `pack:${l.dir}:${computeCheapFingerprint(l.dir, l.files, [])}`)
    .join("\n");
  const combinedCheapParts = [baseCheap];
  if (packsCheap) combinedCheapParts.push(packsCheap);
  if (projectSourcesDir) {
    combinedCheapParts.push(`project:${computeCheapFingerprint(projectSourcesDir, projectFiles, [])}`);
  }
  const cheapFingerprint =
    combinedCheapParts.length === 1
      ? baseCheap
      : crypto.createHash("sha256").update(combinedCheapParts.join("\n")).digest("hex");
  const graphPath = path.join(indexDir, "graph.json");

  if (!force && fastCheck && fs.existsSync(graphPath)) {
    const cached = loadCompiledGraph(indexDir);
    if (
      cached &&
      cached.meta.cheapFingerprint === cheapFingerprint &&
      cached.meta.graphSchemaVersion === GRAPH_SCHEMA_VERSION &&
      cached.meta.engineVersion === ENGINE_VERSION
    ) {
      return { graph: cached, skipped: true, writtenFiles: [] };
    }
  }

  const baseHash = computeSourceHash(sourcesDir, pluginFiles, overrides);
  const packsHash = packLayers
    .map((l) => `pack:${l.dir}:${computeSourceHash(l.dir, l.files, [])}`)
    .join("\n");
  const combinedHashParts = [baseHash];
  if (packsHash) combinedHashParts.push(packsHash);
  if (projectSourcesDir) {
    combinedHashParts.push(`project:${computeSourceHash(projectSourcesDir, projectFiles, [])}`);
  }
  const sourceHash =
    combinedHashParts.length === 1
      ? baseHash
      : crypto.createHash("sha256").update(combinedHashParts.join("\n")).digest("hex");

  if (!force && fs.existsSync(graphPath)) {
    const cached = loadCompiledGraph(indexDir);
    if (
      cached &&
      cached.meta.sourceHash === sourceHash &&
      cached.meta.graphSchemaVersion === GRAPH_SCHEMA_VERSION &&
      cached.meta.engineVersion === ENGINE_VERSION
    ) {
      if (write && cached.meta.cheapFingerprint !== cheapFingerprint) {
        const refreshed = {
          ...cached,
          meta: { ...cached.meta, cheapFingerprint },
        };
        atomicWriteFile(graphPath, JSON.stringify(refreshed, null, 2) + "\n");
        try {
          const st = fs.statSync(graphPath);
          loadedGraphCache.set(graphPath, { mtimeMs: st.mtimeMs, ctimeMs: st.ctimeMs, size: st.size, graph: refreshed });
        } catch {
          loadedGraphCache.delete(graphPath);
        }
        return { graph: refreshed, skipped: true, writtenFiles: [graphPath] };
      }
      return { graph: cached, skipped: true, writtenFiles: [] };
    }
  }

  const domainMap = new Map<string, DomainMeta>();
  const nodes: GraphNode[] = [];
  const seenUids = new Set<string>();
  const uidLayer = new Map<string, "plugin" | "project">();

  for (const entry of orderedEntries) {
    const relPath = entry.relPath;
    const content = fs.readFileSync(entry.abs, "utf8");
    const domain = inferDomain(relPath);
    const ctx = { filePath: entry.abs, relPath, domain, content };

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
        const existingLayer = uidLayer.get(node.uid);
        if (entry.layer === "project" && existingLayer === "plugin") {
          const dropIdx = nodes.findIndex((n) => n.uid === node.uid);
          if (dropIdx >= 0) nodes.splice(dropIdx, 1);
          seenUids.delete(node.uid);
          diagnostics.push({
            code: "SHADOWED_BY_PROJECT",
            severity: "info",
            message: `Project overlay replaces plugin node "${node.uid}" from ${relPath}`,
            filePath: relPath,
            uid: node.uid,
          });
        } else {
          const existingIdx = nodes.findIndex((n) => n.uid === node.uid);
          const existing = existingIdx >= 0 ? nodes[existingIdx] : undefined;
          const canMergeSplit =
            existing &&
            ((existing.parser === "family-table" && node.parser !== "family-table") ||
              (existing.parser !== "family-table" && node.parser === "family-table"));
          if (canMergeSplit && existing) {
            const tableNode = existing.parser === "family-table" ? existing : node;
            const entryNode = existing.parser === "family-table" ? node : existing;
            const merged: GraphNode = {
              ...entryNode,
              family: entryNode.family ?? tableNode.family,
              fallback: entryNode.fallback ?? tableNode.fallback,
            };
            if (tableNode.name !== entryNode.name || tableNode.kind !== entryNode.kind || tableNode.priority !== entryNode.priority) {
              diagnostics.push({
                code: "SPLIT_DOMAIN_MISMATCH",
                severity: "warning",
                message: `Split-domain mismatch on "${node.uid}" between ${tableNode.filePath} and ${entryNode.filePath}; entry file is canonical.`,
                filePath: entryNode.filePath,
                uid: node.uid,
              });
            }
            nodes[existingIdx] = { ...merged, layer: entryNode.layer ?? entry.layer };
            continue;
          }
          diagnostics.push({
            code: "DUPLICATE_UID",
            severity: "error",
            message: `Duplicate node UID "${node.uid}" in ${relPath}`,
            filePath: relPath,
            uid: node.uid,
          });
          continue;
        }
      }
      seenUids.add(node.uid);
      uidLayer.set(node.uid, entry.layer);
      nodes.push({ ...node, layer: entry.layer });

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
      const famRes = resolveTargetUid(node.family, node, byUid, byIdOrSlug);
      if (famRes.uid && famRes.uid !== node.uid) {
        pushEdge(node.uid, famRes.uid, "belongs-to");
      }
    }
    for (const minRef of node.minimums) {
      const target = resolveTargetUid(minRef, node, byUid, byIdOrSlug);
      if (target.uid) {
        pushEdge(target.uid, node.uid, "minimum-of");
      } else if (target.ambiguous) {
        diagnostics.push({
          code: "AMBIGUOUS_REFERENCE",
          severity: "warning",
          message: `Ambiguous minimum "${minRef}" on "${node.uid}": matches ${target.ambiguous.join(", ")}`,
          filePath: node.filePath,
          uid: node.uid,
        });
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
        if (target.uid) {
          pushEdge(node.uid, target.uid, edgeType);
        } else if (target.ambiguous) {
          diagnostics.push({
            code: "AMBIGUOUS_REFERENCE",
            severity: "warning",
            message: `Ambiguous ${edgeType} target "${ref}" on "${node.uid}": matches ${target.ambiguous.join(", ")} (use domain-qualified UID)`,
            filePath: node.filePath,
            uid: node.uid,
          });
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
  }

  const decisionLinks = new Map<string, Set<string>>();
  for (const node of nodes) {
    if (node.kind !== "decision") continue;
    const linked = decisionLinks.get(node.uid) ?? new Set<string>();
    for (const r of node.related) {
      const t = resolveTargetUid(r, node, byUid, byIdOrSlug);
      if (t.uid) linked.add(t.uid);
    }
    decisionLinks.set(node.uid, linked);
  }
  for (const node of nodes) {
    for (const r of node.related) {
      const t = resolveTargetUid(r, node, byUid, byIdOrSlug);
      if (t.uid && byUid.get(t.uid)?.kind === "decision") {
        const linked = decisionLinks.get(t.uid) ?? new Set<string>();
        linked.add(node.uid);
        decisionLinks.set(t.uid, linked);
      }
    }
  }

  for (const node of nodes) {
    if (node.conflicts.length > 0) {
      const hasDecision = node.conflicts.every((cRef) => {
        const targetUid = resolveTargetUid(cRef, node, byUid, byIdOrSlug).uid;
        if (!targetUid) return false;
        for (const linked of decisionLinks.values()) {
          if (linked.has(node.uid) && linked.has(targetUid)) return true;
        }
        return false;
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
    cheapFingerprint,
    generatedAt: new Date().toISOString(),
    stats: {
      domains: domains.length,
      nodes: sortedNodes.length,
      edges: sortedEdges.length,
      parked: sortedNodes.filter((n) => n.status === "parked").length,
      diagnostics: diagnostics.length,
      filesScanned: orderedEntries.length,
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
    writtenFiles.push(graphPath);
  }

  return { graph: validated.data, skipped: false, writtenFiles };
}

export function compileWithConfig(
  config: ResolvedBuzzwordsConfig,
  opts: { force?: boolean; fastCheck?: boolean; write?: boolean } = {},
): CompileResult {
  return compileGraph({
    sourcesDir: config.resolvedPaths.sourcesDir,
    packSourcesDirs: config.resolvedPaths.packSourcesDirs,
    projectSourcesDir: config.resolvedPaths.projectSourcesDir,
    indexDir: config.resolvedPaths.indexDir,
    overrides: config.parsers.overrides,
    force: opts.force,
    fastCheck: opts.fastCheck,
    write: opts.write,
  });
}
