import { formatMicroChecklistDetailed } from "../checklist/formatter.js";
import { compileGraph, loadCompiledGraph } from "../graph/compiler.js";
import { buildStopHarvestDirective } from "../harvester/harvester.js";
import { runSelectionWithTrace } from "../matcher/pipeline.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import type {
  NormalizedHookInput,
  NormalizedHookOutput,
} from "../schemas/hooks.js";
import { hashSessionId, recordTelemetry } from "../telemetry/logger.js";

function getFreshGraph(config: ResolvedBuzzwordsConfig, fastCheck = false) {
  return compileGraph({
    sourcesDir: config.resolvedPaths.sourcesDir,
    projectSourcesDir: config.resolvedPaths.projectSourcesDir,
    indexDir: config.resolvedPaths.indexDir,
    overrides: config.parsers.overrides,
    fastCheck,
  }).graph;
}

export async function handleHookEvent(
  input: NormalizedHookInput,
  config: ResolvedBuzzwordsConfig,
): Promise<NormalizedHookOutput> {
  if (!config.hooks.enabledEvents.includes(input.event)) {
    return {};
  }

  switch (input.event) {
    case "SessionStart": {
      const result = getFreshGraph(config, false);
      const { stats } = result.meta;
      return {
        additionalContext: `Buzzwords engine v${result.meta.engineVersion} ready (${stats.domains} domain(s), ${stats.nodes} node(s), ${stats.parked} parked).`,
      };
    }

    case "UserPromptSubmit": {
      const prompt = input.prompt?.trim() ?? "";
      if (!prompt) return {};
      const graph = loadCompiledGraph(config.resolvedPaths.indexDir) ?? getFreshGraph(config, true);
      const { match, trace } = await runSelectionWithTrace(graph, prompt, config);

      const formatted = match.dormant
        ? null
        : formatMicroChecklistDetailed(match, {
            maxItems: config.selection.maxChecklistItems,
            maxTokens: config.selection.maxInjectedTokens,
            softOverflowPct: config.selection.softOverflowPct,
            hardMaxTokens: config.selection.hardMaxTokens,
            detailLevel: config.selection.detailLevel,
          });

      const outcome =
        !match.dormant && formatted && formatted.emittedUids.length === 0
          ? "dormant_budget_cap"
          : trace.outcome;

      if (config.telemetry.enabled && (!match.dormant || config.telemetry.logMisses)) {
        recordTelemetry(config.resolvedPaths.telemetryFile, true, {
          event: "match",
          traceId: trace.traceId,
          sessionId: hashSessionId(input.sessionId),
          engineVersion: graph.meta.engineVersion,
          graphRevision: graph.meta.sourceHash.slice(0, 12),
          strategy: trace.strategy,
          outcome,
          durationMs: trace.durationMs,
          eligibleDomains: trace.eligibleDomains,
          dormant: match.dormant,
          retrievedCount: match.matches.length,
          emittedUids: formatted?.emittedUids ?? [],
          omittedCount: formatted?.omittedCount ?? 0,
          estimatedTokens: formatted?.estimatedTokens ?? 0,
          coveredDomains: match.coveredDomains,
          missingTermCount: match.missingCategories.length,
          rankings: trace.rankings,
          ...(trace.semantic ? { semantic: trace.semantic } : {}),
          hookEvent: input.event,
        });
      }

      if (!formatted || formatted.emittedUids.length === 0) return {};
      return { additionalContext: formatted.text };
    }

    case "PreToolUse":
    case "PostToolUse": {
      return {};
    }

    case "Stop": {
      const directive = buildStopHarvestDirective({
        autoTriggerHarvester: config.review.autoTriggerHarvester,
        autoTriggerReviewerAgent: config.review.autoTriggerReviewerAgent,
        approvalMode: config.review.approvalMode,
        maxCandidates: config.review.maxCandidatesPerSession,
      });
      return directive ? { additionalContext: directive } : {};
    }
  }
}
