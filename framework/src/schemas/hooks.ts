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

export const HarvestCandidateSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  domain: z.string().min(1),
  family: z.string().optional(),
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
  name: z.string().min(1),
  prompt: z.string().min(1),
  type: z.enum(["positive", "overlap", "gate-rejection", "dormancy"]),
  expectInclude: z.array(z.string()).default([]),
  expectExclude: z.array(z.string()).default([]),
  expectDomains: z.array(z.string()).optional(),
  expectDormant: z.boolean().optional(),
  excludeDomains: z.array(z.string()).default([]),
});

export type ProbeCase = z.infer<typeof ProbeCaseSchema>;

export const ProbeSuiteSchema = z.object({
  name: z.string().min(1),
  cases: z.array(ProbeCaseSchema).min(1),
});

export type ProbeSuite = z.infer<typeof ProbeSuiteSchema>;
