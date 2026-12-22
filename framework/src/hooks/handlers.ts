import fs from "node:fs";
import path from "node:path";
import { formatMicroChecklistDetailed } from "../checklist/formatter.js";
import { compileGraph } from "../graph/compiler.js";
import { buildStopHarvestDirective } from "../harvester/harvester.js";
import { runSelectionWithTrace } from "../matcher/pipeline.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import type {
  NormalizedHookInput,
  NormalizedHookOutput,
} from "../schemas/hooks.js";
import { hashSessionId, recordTelemetry } from "../telemetry/logger.js";

const MAX_TRACKED_SESSIONS = 20;

interface ActiveChecklistState {
  updatedAt: string;
  projectDir: string;
  uids: string[];
  minimums: string[];
}

function getFreshGraph(config: ResolvedBuzzwordsConfig) {
  return compileGraph({
    sourcesDir: config.resolvedPaths.sourcesDir,
    indexDir: config.resolvedPaths.indexDir,
    overrides: config.parsers.overrides,
  }).graph;
}

function updateActiveChecklist(
  filePath: string,
  sessionId: string,
  projectDir: string,
  uids: string[],
  minimums: string[],
): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    let sessions: Record<string, ActiveChecklistState> = {};
    if (fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
          sessions?: Record<string, ActiveChecklistState>;
        };
        if (parsed && typeof parsed.sessions === "object" && parsed.sessions) {
          sessions = parsed.sessions;
        }
      } catch {
        sessions = {};
      }
    }

    const key = `${projectDir}::${sessionId}`;
    if (uids.length === 0) {
      delete sessions[key];
    } else {
      sessions[key] = {
        updatedAt: new Date().toISOString(),
        projectDir,
        uids,
        minimums,
      };
    }

    const trimmed = Object.entries(sessions)
      .sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_TRACKED_SESSIONS);

    fs.writeFileSync(
      filePath,
      JSON.stringify({ sessions: Object.fromEntries(trimmed) }, null, 2) + "\n",
      "utf8",
    );
  } catch {
    // Best-effort state write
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
      const graph = getFreshGraph(config);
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

      updateActiveChecklist(
        config.resolvedPaths.activeChecklistFile,
        input.sessionId,
        input.cwd,
        formatted?.emittedUids ?? [],
        match.requiredMinimums,
      );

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
