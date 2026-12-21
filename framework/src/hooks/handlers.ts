import fs from "node:fs";
import path from "node:path";
import { formatSelection, runSelection } from "../matcher/pipeline.js";
import { compileGraph, loadCompiledGraph } from "../graph/compiler.js";
import { buildStopHarvestDirective } from "../harvester/harvester.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import type {
  NormalizedHookInput,
  NormalizedHookOutput,
} from "../schemas/hooks.js";
import { recordTelemetry } from "../telemetry/logger.js";

function getOrCompileGraph(config: ResolvedBuzzwordsConfig) {
  const cached = loadCompiledGraph(config.resolvedPaths.indexDir);
  if (cached) return cached;
  return compileGraph({
    sourcesDir: config.resolvedPaths.sourcesDir,
    indexDir: config.resolvedPaths.indexDir,
    overrides: config.parsers.overrides,
  }).graph;
}

function saveActiveChecklist(
  filePath: string,
  sessionId: string,
  uids: string[],
  minimums: string[],
): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(
      filePath,
      JSON.stringify(
        {
          sessionId,
          updatedAt: new Date().toISOString(),
          uids,
          minimums,
        },
        null,
        2,
      ) + "\n",
      "utf8",
    );
  } catch {
    // Non-fatal state write
  }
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
      const result = compileGraph({
        sourcesDir: config.resolvedPaths.sourcesDir,
        indexDir: config.resolvedPaths.indexDir,
        overrides: config.parsers.overrides,
      });
      const { stats } = result.graph.meta;
      return {
        additionalContext: `Buzzwords engine v${result.graph.meta.engineVersion} ready (${stats.domains} domain(s), ${stats.nodes} node(s), ${stats.parked} parked).`,
      };
    }

    case "UserPromptSubmit": {
      const prompt = input.prompt?.trim() ?? "";
      if (!prompt) return {};
      const graph = getOrCompileGraph(config);
      const match = await runSelection(graph, prompt, config);

      if (config.telemetry.enabled && (!match.dormant || config.telemetry.logMisses)) {
        recordTelemetry(config.resolvedPaths.telemetryFile, true, {
          event: "match",
          sessionId: input.sessionId,
          queryPreview: prompt.slice(0, 80),
          dormant: match.dormant,
          matchedUids: match.matches.map((m) => m.node.uid),
          coveredDomains: match.coveredDomains,
          missingCategories: match.missingCategories,
          hookEvent: input.event,
        });
      }

      if (match.dormant) return {};

      saveActiveChecklist(
        config.resolvedPaths.activeChecklistFile,
        input.sessionId,
        match.matches.map((m) => m.node.uid),
        match.requiredMinimums,
      );

      const checklist = formatSelection(match, config);
      return { additionalContext: checklist };
    }

    case "PreToolUse":
    case "PostToolUse": {
      // Advisory no-op in v0.1.0; deterministic tool checks belong to future domain rules.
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
