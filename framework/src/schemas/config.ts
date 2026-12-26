import { z } from "zod";

export const HookEventNameSchema = z.enum([
  "SessionStart",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "Stop",
]);

export type HookEventName = z.infer<typeof HookEventNameSchema>;

export const ParserNameSchema = z.enum([
  "family-table",
  "frontmatter-node",
  "structured-data",
  "generic-markdown",
]);

export type ParserName = z.infer<typeof ParserNameSchema>;

export const ApprovalModeSchema = z.enum(["mandatory", "optional", "off"]);
export type ApprovalMode = z.infer<typeof ApprovalModeSchema>;

export const ParserOverrideSchema = z.object({
  glob: z.string().min(1),
  parser: ParserNameSchema,
});

export const BuzzwordsConfigSchema = z.object({
  configVersion: z.literal(1),
  paths: z
    .object({
      // Relative to config file; shipped plugin sources must stay inside `plugin/`.
      sourcesDir: z.string().min(1).default("./sources"),
      // Optional project overlay walked up from cwd (stops at `.git`); "" disables.
      projectSourcesDir: z.string().default(".buzzwords/sources"),
      // Local dev defaults only; installed hosts write to PLUGIN_DATA / CLAUDE_PLUGIN_DATA.
      indexDir: z.string().min(1).default("./.state/index"),
      stateDir: z.string().min(1).default("./.state"),
    })
    .prefault({}),
  hooks: z
    .object({
      mode: z.enum(["advisory", "strict"]).default("advisory"),
      timeoutMs: z.number().int().min(100).max(60000).default(5000),
      enabledEvents: z
        .array(HookEventNameSchema)
        .default(["SessionStart", "UserPromptSubmit", "Stop"]),
    })
    .prefault({}),
  selection: z
    .object({
      maxChecklistItems: z.number().int().min(1).max(200).default(10),
      maxInjectedTokens: z.number().int().min(50).max(30000).default(450),
      softOverflowPct: z.number().min(0).max(50).default(15),
      hardMaxTokens: z.number().int().min(50).max(60000).optional(),
      detailLevel: z.enum(["compact", "standard", "rich"]).default("standard"),
      strategy: z.enum(["legacy", "bm25f"]).default("bm25f"),
      freshnessTtlMs: z.number().int().min(0).max(3_600_000).default(0),
      minScore: z.number().min(0).default(1),
      includeDomains: z.array(z.string().min(1)).default([]),
      excludeDomains: z.array(z.string().min(1)).default([]),
      includeExperimental: z.boolean().default(false),
    })
    .refine(
      (s) => s.hardMaxTokens === undefined || s.hardMaxTokens >= s.maxInjectedTokens,
      "hardMaxTokens must be >= maxInjectedTokens",
    )
    .prefault({}),
  parsers: z
    .object({
      overrides: z.array(ParserOverrideSchema).default([]),
    })
    .prefault({}),
  review: z
    .object({
      autoTriggerHarvester: z.boolean().default(false),
      autoTriggerReviewerAgent: z.boolean().default(false),
      approvalMode: ApprovalModeSchema.default("mandatory"),
      generalizabilityCheck: z.boolean().default(true),
      maxCandidatesPerSession: z.number().int().min(1).max(50).default(5),
    })
    .prefault({}),
  telemetry: z
    .object({
      enabled: z.boolean().default(true),
      logMisses: z.boolean().default(true),
    })
    .prefault({}),
  packs: z
    .object({
      registryRepo: z.string().min(1).default("SaiSurla/buzzwords-packs"),
      allowRemoteInstall: z.boolean().default(true),
      extraAllowedHosts: z.array(z.string().min(1)).default([]),
    })
    .prefault({}),
  decision: z
    .object({
      enabled: z.boolean().default(false),
      model: z.string().min(1).default("gemini-decision-2"),
      apiBaseUrl: z
        .string()
        .url()
        .default("https://generativelanguage.googleapis.com/v1beta"),
      apiKeyEnvVar: z.string().min(1).default("GEMINI_API_KEY"),
      confidenceThreshold: z.number().min(0).max(1).default(0.7),
      rejectThreshold: z.number().min(0).max(1).default(0.35),
      timeoutMs: z.number().int().min(100).max(10000).default(800),
      maxRouteCandidates: z.number().int().min(1).max(500).default(60),
      rerankPoolSize: z.number().int().min(1).max(500).default(50),
      useFor: z
        .object({
          routing: z.boolean().default(true),
          reranking: z.boolean().default(true),
          generalizability: z.boolean().default(true),
        })
        .prefault({}),
    })
    .prefault({}),
});

export type BuzzwordsConfig = z.infer<typeof BuzzwordsConfigSchema>;

export interface ProjectScope {
  root?: string;
  key?: string;
  mode: "explicit" | "git-worktree" | "marker" | "unbound";
  overlayDir?: string;
}

export interface ResolvedBuzzwordsConfig extends BuzzwordsConfig {
  configPath: string;
  baseDir: string;
  projectScope?: ProjectScope;
  resolvedPaths: {
    sourcesDir: string;
    packSourcesDirs?: string[];
    packsRootDir?: string;
    projectPacksRootDir?: string;
    projectSourcesDir?: string;
    indexDir: string;
    stateDir: string;
    parkingDir: string;
    telemetryFile: string;
  };
}
