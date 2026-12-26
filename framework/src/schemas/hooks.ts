import { z } from "zod";
import { HookEventNameSchema } from "./config.js";
import { ApplicabilitySchema, NodeKindSchema, PrioritySchema } from "./graph.js";

export const NormalizedHookInputSchema = z.object({
  event: HookEventNameSchema,
  sessionId: z.string().default("default"),
  cwd: z.string().default(process.cwd()),
  prompt: z.string().optional(),
  toolName: z.string().optional(),
  toolInput: z.record(z.string(), z.unknown()).optional(),
  toolOutput: z.unknown().optional(),
  transcriptPath: z.string().optional(),
  raw: z.record(z.string(), z.unknown()).default({}),
});

export type NormalizedHookInput = z.infer<typeof NormalizedHookInputSchema>;

export const NormalizedHookOutputSchema = z.object({
  additionalContext: z.string().optional(),
  decision: z.enum(["allow", "deny", "block", "continue"]).optional(),
  reason: z.string().optional(),
  systemMessage: z.string().optional(),
});

export type NormalizedHookOutput = z.infer<typeof NormalizedHookOutputSchema>;

const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;
const SAFE_IDENT_RE = /^[a-z0-9](?:[a-z0-9_-]{0,78}[a-z0-9])?$/i;

export const SafeIdentifierSchema = z
  .string()
  .min(1)
  .max(80)
  .refine(
    (v) => SAFE_IDENT_RE.test(v) && !WINDOWS_RESERVED_RE.test(v),
    "Must be a safe identifier (letters, digits, hyphen, underscore; no path separators or reserved device names)",
  );

export const HarvestCandidateSchema = z.object({
  name: z.string().min(1),
  slug: SafeIdentifierSchema,
  domain: SafeIdentifierSchema,
  family: SafeIdentifierSchema.optional(),
  kind: NodeKindSchema.default("rule"),
  priority: PrioritySchema.default("situational"),
  applicability: ApplicabilitySchema.default("recommended"),
  summary: z.string().min(5).max(240),
  rationale: z.string().min(5).max(500),
  aliases: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  generalizable: z.boolean(),
  evidenceSessionId: z.string().optional(),
  sourceUrl: z.string().optional(),
});

export type HarvestCandidate = z.infer<typeof HarvestCandidateSchema>;

export const ProbeCaseSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
  provenance: z.enum(["captured", "reconstructed", "authored"]).optional(),
  prompt: z.string().min(1),
  type: z.enum(["positive", "overlap", "gate-rejection", "dormancy"]).optional(),
  requires: z.enum(["lexical", "semantic"]).default("lexical"),
  expectInclude: z.array(z.string()).default([]),
  expectExclude: z.array(z.string()).default([]),
  acceptable: z.array(z.string()).default([]),
  unjudged: z.array(z.string()).default([]),
  expectMinimums: z.array(z.string()).default([]),
  expectDomains: z.array(z.string()).optional(),
  expectDormant: z.boolean().optional(),
  mustAbstain: z.boolean().optional(),
  maxNoise: z.number().int().min(0).optional(),
  requireDelivered: z.boolean().default(false),
  excludeDomains: z.array(z.string()).default([]),
}).refine((c) => Boolean(c.id || c.name), "Each case requires an id or name");

export type ProbeCase = z.infer<typeof ProbeCaseSchema>;

export const ProbeSuiteSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  cases: z.array(ProbeCaseSchema).min(1),
});

export type ProbeSuite = z.infer<typeof ProbeSuiteSchema>;
