import { z } from "zod";
import { ParserNameSchema } from "./config.js";

export const GRAPH_SCHEMA_VERSION = "1.0.0";
export const ENGINE_VERSION = "0.5.1";

export const NodeTypeSchema = z.enum([
  "entrypoint",
  "index",
  "family",
  "entry",
  "constraint",
  "guide",
  "router",
  "meta",
]);

export const NodeKindSchema = z.enum([
  "principle",
  "pattern",
  "antipattern",
  "checklist",
  "rule",
  "decision",
  "case",
  "metric",
]);

export const PrioritySchema = z.enum(["always", "situational", "niche"]);

export const ApplicabilitySchema = z.enum([
  "mandatory",
  "recommended",
  "optional",
  "conditional",
  "exception",
]);

export const StatusSchema = z.enum([
  "active",
  "experimental",
  "parked",
  "deprecated",
]);

export const SeveritySchema = z.enum(["blocker", "major", "minor"]);

export const EdgeTypeSchema = z.enum([
  "belongs-to",
  "related",
  "depends-on",
  "conflicts",
  "same-as",
  "distinct-from",
  "supersedes",
  "minimum-of",
]);

export type EdgeType = z.infer<typeof EdgeTypeSchema>;

export const SourceProvenanceSchema = z
  .object({
    url: z.string().optional(),
    license: z.string().optional(),
    author: z.string().optional(),
    fetched: z.string().optional(),
    commit: z.string().optional(),
  })
  .passthrough();

export const ChecklistItemSchema = z.object({
  id: z.string().optional(),
  check: z.string().min(1),
  severity: z.string().optional(),
});

export const DecisionBranchesSchema = z.object({
  if: z.array(z.string()).default([]),
  then: z.array(z.string()).default([]),
  else: z.array(z.string()).default([]),
});

export const GraphNodeSchema = z.object({
  uid: z.string().min(1),
  id: z.string().optional(),
  slug: z.string().min(1),
  name: z.string().min(1),
  domain: z.string().min(1),
  family: z.string().optional(),
  type: NodeTypeSchema.default("entry"),
  kind: NodeKindSchema.default("principle"),
  priority: PrioritySchema.default("situational"),
  applicability: ApplicabilitySchema.optional(),
  status: StatusSchema.default("active"),
  summary: z.string().default(""),
  aliases: z.array(z.string()).default([]),
  signals: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  facets: z.record(z.string(), z.array(z.string())).default({}),
  scope: z.string().optional(),
  effect: z.string().optional(),
  fallback: z.string().optional(),
  items: z.array(ChecklistItemSchema).optional(),
  when: z.string().optional(),
  then: z.string().optional(),
  unless: z.string().optional(),
  branches: DecisionBranchesSchema.optional(),
  problem: z.string().optional(),
  context: z.string().optional(),
  solution: z.string().optional(),
  outcome: z.string().optional(),
  measure: z.string().optional(),
  target: z.string().optional(),
  window: z.string().optional(),
  minimums: z.array(z.string()).default([]),
  related: z.array(z.string()).default([]),
  conflicts: z.array(z.string()).default([]),
  sameAs: z.array(z.string()).default([]),
  distinctFrom: z.array(z.string()).default([]),
  supersedes: z.array(z.string()).default([]),
  dependsOn: z.array(z.string()).default([]),
  source: SourceProvenanceSchema.optional(),
  filePath: z.string().min(1),
  lineStart: z.number().int().min(1).default(1),
  lineEnd: z.number().int().min(1).optional(),
  parser: ParserNameSchema,
  layer: z.enum(["plugin", "project"]).optional(),
  extras: z.record(z.string(), z.unknown()).default({}),
});

export type GraphNode = z.infer<typeof GraphNodeSchema>;

export const GraphEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  type: EdgeTypeSchema,
});

export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

export const DomainMetaSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  triggers: z.array(z.string()).default([]),
  negativeTriggers: z.array(z.string()).default([]),
  facets: z.record(z.string(), z.array(z.string())).default({}),
  priorityScale: z.array(z.string()).default(["always", "situational", "niche"]),
  fallbackScale: z.array(z.string()).nullable().default(null),
  sourcePath: z.string().min(1),
});

export type DomainMeta = z.infer<typeof DomainMetaSchema>;

export const DiagnosticSeveritySchema = z.enum(["error", "warning", "info"]);

export const GraphDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: DiagnosticSeveritySchema,
  message: z.string().min(1),
  filePath: z.string().optional(),
  uid: z.string().optional(),
});

export type GraphDiagnostic = z.infer<typeof GraphDiagnosticSchema>;

export const GraphMetaSchema = z.object({
  graphSchemaVersion: z.string(),
  engineVersion: z.string(),
  sourceHash: z.string(),
  cheapFingerprint: z.string().optional(),
  generatedAt: z.string(),
  stats: z.object({
    domains: z.number().int().min(0),
    nodes: z.number().int().min(0),
    edges: z.number().int().min(0),
    parked: z.number().int().min(0),
    diagnostics: z.number().int().min(0),
    filesScanned: z.number().int().min(0),
  }),
});

export type GraphMeta = z.infer<typeof GraphMetaSchema>;

export const CompiledGraphSchema = z.object({
  meta: GraphMetaSchema,
  domains: z.array(DomainMetaSchema),
  nodes: z.array(GraphNodeSchema),
  edges: z.array(GraphEdgeSchema),
  invertedIndex: z.record(z.string(), z.array(z.string())),
  diagnostics: z.array(GraphDiagnosticSchema),
});

export type CompiledGraph = z.infer<typeof CompiledGraphSchema>;
