import path from "node:path";
import { parse as parseYaml } from "yaml";
import type { ParserName } from "../schemas/config.js";
import type {
  DomainMeta,
  GraphDiagnostic,
  GraphNode,
} from "../schemas/graph.js";

export interface ParserContext {
  filePath: string; // absolute path
  relPath: string; // POSIX relative path from sourcesDir
  domain: string;
  content: string;
}

export interface ParsedFileResult {
  domainMeta?: Partial<DomainMeta>;
  nodes: GraphNode[];
  diagnostics: GraphDiagnostic[];
}

export interface FormatParser {
  readonly name: ParserName;
  canParse(ctx: ParserContext): boolean;
  parse(ctx: ParserContext): ParsedFileResult;
}

export interface FrontmatterSplit {
  data: Record<string, unknown>;
  body: string;
  bodyStartLine: number;
  hasFrontmatter: boolean;
  error?: string;
}

export function extractFrontmatter(content: string): FrontmatterSplit {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { data: {}, body: normalized, bodyStartLine: 1, hasFrontmatter: false };
  }
  const endIdx = normalized.indexOf("\n---", 4);
  if (endIdx === -1) {
    return {
      data: {},
      body: normalized,
      bodyStartLine: 1,
      hasFrontmatter: false,
      error: "Unclosed YAML frontmatter delimiter",
    };
  }
  const fmRaw = normalized.slice(4, endIdx);
  const afterFence = normalized.slice(endIdx + 4);
  const body = afterFence.startsWith("\n") ? afterFence.slice(1) : afterFence;
  const bodyStartLine = normalized.slice(0, endIdx + 4).split("\n").length + 1;

  try {
    const parsed = parseYaml(fmRaw);
    const data =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    return { data, body, bodyStartLine, hasFrontmatter: true };
  } catch (err) {
    return {
      data: {},
      body,
      bodyStartLine,
      hasFrontmatter: true,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "node";
}

export function toStringArray(value: unknown): string[] {
  if (!value) return [];
  const rawList = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function toStatementArray(value: unknown): string[] {
  if (!value) return [];
  const rawList = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? [value]
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function toFacetMap(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string[]> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const vals = toStringArray(raw);
    if (vals.length > 0) out[key] = vals;
  }
  return out;
}

export function normalizePriority(
  value: unknown,
): "always" | "situational" | "niche" {
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "a" || s === "always" || s === "core" || s === "high") return "always";
  if (s === "n" || s === "niche" || s === "rare" || s === "low") return "niche";
  return "situational";
}

export function normalizeKind(
  value: unknown,
):
  | "principle"
  | "pattern"
  | "antipattern"
  | "checklist"
  | "rule"
  | "decision"
  | "case"
  | "metric" {
  const s = String(value ?? "").trim().toLowerCase();
  switch (s) {
    case "principle":
    case "pattern":
    case "antipattern":
    case "checklist":
    case "rule":
    case "decision":
    case "case":
    case "metric":
      return s;
    default:
      return "pattern";
  }
}

export function normalizeType(
  value: unknown,
):
  | "entrypoint"
  | "index"
  | "family"
  | "entry"
  | "constraint"
  | "guide"
  | "router"
  | "meta" {
  const s = String(value ?? "").trim().toLowerCase();
  switch (s) {
    case "entrypoint":
    case "index":
    case "family":
    case "entry":
    case "constraint":
    case "guide":
    case "router":
    case "meta":
      return s;
    default:
      return "entry";
  }
}

const VALID_TYPES = new Set([
  "entrypoint",
  "index",
  "family",
  "entry",
  "constraint",
  "guide",
  "router",
  "meta",
]);

const VALID_KINDS = new Set([
  "principle",
  "pattern",
  "antipattern",
  "checklist",
  "rule",
  "decision",
  "case",
  "metric",
]);

const VALID_APPLICABILITY = new Set([
  "mandatory",
  "recommended",
  "optional",
  "conditional",
  "exception",
]);

export function resolveNodeType(
  raw: unknown,
  relPath: string,
  diagnostics: GraphDiagnostic[],
  defaultType: GraphNode["type"] = "entry",
  uid?: string,
): GraphNode["type"] {
  if (raw === undefined || raw === null || String(raw).trim() === "") return defaultType;
  const s = String(raw).trim().toLowerCase();
  if (VALID_TYPES.has(s)) return s as GraphNode["type"];
  diagnostics.push({
    code: "INVALID_TYPE",
    severity: "warning",
    message: `Invalid type "${String(raw)}" in ${relPath}; defaulting to "${defaultType}".`,
    filePath: relPath,
    ...(uid ? { uid } : {}),
  });
  return defaultType;
}

export function resolveNodeKind(
  raw: unknown,
  relPath: string,
  diagnostics: GraphDiagnostic[],
  defaultKind: GraphNode["kind"] = "pattern",
  uid?: string,
): GraphNode["kind"] {
  if (raw === undefined || raw === null || String(raw).trim() === "") return defaultKind;
  const s = String(raw).trim().toLowerCase();
  if (VALID_KINDS.has(s)) return s as GraphNode["kind"];
  diagnostics.push({
    code: "INVALID_KIND",
    severity: "warning",
    message: `Invalid kind "${String(raw)}" in ${relPath}; defaulting to "${defaultKind}".`,
    filePath: relPath,
    ...(uid ? { uid } : {}),
  });
  return defaultKind;
}

export function resolveNodePriority(
  raw: unknown,
  relPath: string,
  diagnostics: GraphDiagnostic[],
  defaultPriority: GraphNode["priority"] = "situational",
  uid?: string,
): GraphNode["priority"] {
  if (raw === undefined || raw === null || String(raw).trim() === "") return defaultPriority;
  const s = String(raw).trim().toLowerCase();
  if (s === "a" || s === "always" || s === "core" || s === "high") return "always";
  if (s === "s" || s === "situational" || s === "medium") return "situational";
  if (s === "n" || s === "niche" || s === "rare" || s === "low") return "niche";
  diagnostics.push({
    code: "INVALID_PRIORITY",
    severity: "warning",
    message: `Invalid priority "${String(raw)}" in ${relPath}; defaulting to "${defaultPriority}".`,
    filePath: relPath,
    ...(uid ? { uid } : {}),
  });
  return defaultPriority;
}

export function resolveNodeApplicability(
  raw: unknown,
  relPath: string,
  diagnostics: GraphDiagnostic[],
  uid?: string,
): GraphNode["applicability"] {
  if (raw === undefined || raw === null || String(raw).trim() === "") return undefined;
  const s = String(raw).trim().toLowerCase();
  if (VALID_APPLICABILITY.has(s)) return s as GraphNode["applicability"];
  diagnostics.push({
    code: "INVALID_APPLICABILITY",
    severity: "warning",
    message: `Invalid applicability "${String(raw)}" in ${relPath}; ignoring.`,
    filePath: relPath,
    ...(uid ? { uid } : {}),
  });
  return undefined;
}

export function extractKindFields(data: Record<string, unknown>): Partial<GraphNode> {
  const out: Partial<GraphNode> = {};
  if (Array.isArray(data.items)) {
    const items = data.items
      .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === "object" && !Array.isArray(it)))
      .map((it) => ({
        ...(typeof it.id === "string" && it.id.trim() ? { id: it.id.trim() } : {}),
        check: String(it.check ?? it.name ?? "").trim(),
        ...(typeof it.severity === "string" && it.severity.trim() ? { severity: it.severity.trim() } : {}),
      }))
      .filter((it) => it.check.length > 0);
    if (items.length > 0) out.items = items;
  }
  if (typeof data.when === "string" && data.when.trim()) out.when = data.when.trim();
  if (typeof data.then === "string" && data.then.trim()) out.then = data.then.trim();
  if (typeof data.unless === "string" && data.unless.trim()) out.unless = data.unless.trim();
  if (Array.isArray(data.if) || Array.isArray(data.then) || Array.isArray(data.else) || typeof data.if === "string" || typeof data.else === "string") {
    out.branches = {
      if: toStatementArray(data.if),
      then: toStatementArray(data.then),
      else: toStatementArray(data.else),
    };
  }
  if (typeof data.problem === "string" && data.problem.trim()) out.problem = data.problem.trim();
  if (typeof data.context === "string" && data.context.trim()) out.context = data.context.trim();
  if (typeof data.solution === "string" && data.solution.trim()) out.solution = data.solution.trim();
  if (typeof data.outcome === "string" && data.outcome.trim()) out.outcome = data.outcome.trim();
  if (typeof data.measure === "string" && data.measure.trim()) out.measure = data.measure.trim();
  if (typeof data.target === "string" && data.target.trim()) out.target = data.target.trim();
  if (typeof data.window === "string" && data.window.trim()) out.window = data.window.trim();
  return out;
}

export function isParkedPath(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, "/").toLowerCase();
  return /(?:^|\/)parking(?:\/|$)/.test(normalized);
}

export function normalizeStatus(
  value: unknown,
): "active" | "experimental" | "parked" | "deprecated" {
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "experimental" || s === "parked" || s === "deprecated") return s;
  return "active";
}

export function resolveNodeStatus(
  rawStatus: unknown,
  relPath: string,
  diagnostics: GraphDiagnostic[],
  defaultStatus: "active" | "experimental" | "parked" | "deprecated" = "active",
  uid?: string,
  deprecatedFlag?: unknown,
): "active" | "experimental" | "parked" | "deprecated" {
  const parked = isParkedPath(relPath);
  if (deprecatedFlag === true) return parked ? "parked" : "deprecated";
  if (rawStatus === undefined || rawStatus === null || String(rawStatus).trim() === "") {
    return parked ? "parked" : defaultStatus;
  }
  const s = String(rawStatus).trim().toLowerCase();
  if (s === "active" || s === "experimental" || s === "parked" || s === "deprecated") {
    return parked ? "parked" : s;
  }
  diagnostics.push({
    code: "INVALID_STATUS",
    severity: "warning",
    message: `Invalid status "${String(rawStatus)}" in ${relPath}; defaulting to "${parked ? "parked" : defaultStatus}".`,
    filePath: relPath,
    ...(uid ? { uid } : {}),
  });
  return parked ? "parked" : defaultStatus;
}

export function normalizeApplicability(
  value: unknown,
): "mandatory" | "recommended" | "optional" | "conditional" | "exception" | undefined {
  const s = String(value ?? "").trim().toLowerCase();
  switch (s) {
    case "mandatory":
    case "recommended":
    case "optional":
    case "conditional":
    case "exception":
      return s;
    default:
      return undefined;
  }
}

export function pickExtras(
  data: Record<string, unknown>,
  knownKeys: Set<string>,
): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!knownKeys.has(k) && v !== undefined) extras[k] = v;
  }
  return extras;
}

export function stripFencedCodeBlocks(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let fenceChar: string | null = null;
  let fenceLen = 0;
  return lines
    .map((line) => {
      const open = line.match(/^\s*(`{3,}|~{3,})/);
      if (fenceChar === null && open?.[1]) {
        fenceChar = open[1][0]!;
        fenceLen = open[1].length;
        return "";
      }
      if (fenceChar !== null) {
        const closeRe = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
        if (closeRe.test(line)) {
          fenceChar = null;
          fenceLen = 0;
        }
        return "";
      }
      return line;
    })
    .join("\n");
}

export function firstHeading(body: string): string | undefined {
  const match = body.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim();
}

export function fileStem(relPath: string): string {
  return path.posix.basename(relPath, path.posix.extname(relPath));
}
