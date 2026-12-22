import { formatMicroChecklist } from "../checklist/formatter.js";
import {
  rerankCandidatesWithDecisionDetailed,
  scoreEntriesWithDecisionDetailed,
} from "../decision/gemini-decision.js";
import { matchQuery, type MatchResult } from "./matcher.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import type { CompiledGraph } from "../schemas/graph.js";
import {
  createTraceId,
  sanitizeReasonCode,
  type RankingTuple,
  type SemanticTraceMeta,
  type TraceOutcome,
  type TraceStrategy,
} from "../telemetry/logger.js";

export interface SelectionTrace {
  traceId: string;
  strategy: TraceStrategy;
  outcome: TraceOutcome;
  durationMs: number;
  eligibleDomains: string[];
  rankings: RankingTuple[];
  semantic?: SemanticTraceMeta;
}

export interface SelectionWithTrace {
  match: MatchResult;
  trace: SelectionTrace;
}

function computeRequiredMinimums(
  graph: CompiledGraph,
  matches: MatchResult["matches"],
): string[] {
  const minimumsSet = new Set<string>();
  const familyNodes = new Map(
    graph.nodes.filter((n) => n.type === "family").map((n) => [`${n.domain}:${n.slug}`, n]),
  );
  for (const m of matches) {
    if (m.node.family) {
      const fam = familyNodes.get(`${m.node.domain}:${m.node.family}`);
      if (fam) {
        for (const min of fam.minimums) minimumsSet.add(min);
      }
    }
  }
  return [...minimumsSet].sort();
}

function buildRankings(matches: MatchResult["matches"]): RankingTuple[] {
  return matches.slice(0, 15).map((m, idx) => [
    m.node.uid,
    idx + 1,
    m.score,
    sanitizeReasonCode(m.reasons[0]),
  ]);
}

export async function runSelectionWithTrace(
  graph: CompiledGraph,
  prompt: string,
  config: ResolvedBuzzwordsConfig,
): Promise<SelectionWithTrace> {
  const start = performance.now();
  const traceId = createTraceId();

  const match = matchQuery(graph, prompt, {
    maxItems: config.selection.maxChecklistItems,
    minScore: config.selection.minScore,
    includeDomains: config.selection.includeDomains,
    excludeDomains: config.selection.excludeDomains,
    includeExperimental: config.selection.includeExperimental,
  });

  const excludedSet = new Set(match.excluded.map((e) => e.domain.toLowerCase()));
  const eligibleDomains = graph.domains
    .map((d) => d.id)
    .filter((id) => !excludedSet.has(id.toLowerCase()));

  let strategy: TraceStrategy = "deterministic";
  let semantic: SemanticTraceMeta | undefined;
  let outcome: TraceOutcome = "selected";

  if (match.dormant) {
    if (graph.nodes.length === 0) {
      outcome = "dormant_empty_kb";
    } else if (eligibleDomains.length === 0) {
      outcome = "dormant_excluded_domains";
    } else {
      outcome = "dormant_weak_evidence";
    }
  }

  if (config.decision.enabled) {
    if (match.dormant && config.decision.useFor.routing) {
      const candidateEntries = graph.nodes.filter(
        (n) =>
          !excludedSet.has(n.domain.toLowerCase()) &&
          n.type === "entry" &&
          (n.status === "active" || (n.status === "experimental" && config.selection.includeExperimental)),
      );
      if (candidateEntries.length > 0) {
        strategy = "hybrid-route";
        const scored = await scoreEntriesWithDecisionDetailed(
          config.decision,
          prompt,
          candidateEntries,
        );
        semantic = {
          status: scored.meta.status,
          reason: scored.meta.reason,
          model: config.decision.model,
          durationMs: scored.meta.durationMs,
          inputTokens: scored.meta.inputTokens,
          candidateCount: Math.min(candidateEntries.length, 60),
          changedTopSet: false,
        };
        if (scored.meta.status === "unavailable" || scored.meta.status === "error") {
          outcome = "provider_unavailable";
        } else if (scored.scores && scored.scores.size > 0) {
          const picked = candidateEntries
            .filter((n) => scored.scores!.has(n.uid))
            .map((node) => ({
              node,
              score: Number((scored.scores!.get(node.uid)! * 10).toFixed(2)),
              reasons: [`semantic-route:${node.domain}`],
            }))
            .filter((m) => m.score >= config.selection.minScore)
            .sort((a, b) => b.score - a.score)
            .slice(0, config.selection.maxChecklistItems);
          if (picked.length > 0) {
            match.matches = picked;
            match.coveredDomains = [...new Set(picked.map((m) => m.node.domain))].sort();
            match.requiredMinimums = computeRequiredMinimums(graph, match.matches);
            match.dormant = false;
            outcome = "selected";
            semantic.changedTopSet = true;
          }
        }
      } else {
        semantic = { status: "skipped", reason: "no_eligible_entries" };
      }
    } else if (!match.dormant && config.decision.useFor.reranking && match.matches.length > 1) {
      strategy = "hybrid-rerank";
      const beforeOrder = match.matches.map((m) => m.node.uid).join(",");
      const reranked = await rerankCandidatesWithDecisionDetailed(
        config.decision,
        prompt,
        match.matches.map((m) => m.node),
      );
      semantic = {
        status: reranked.meta.status,
        reason: reranked.meta.reason,
        model: config.decision.model,
        durationMs: reranked.meta.durationMs,
        inputTokens: reranked.meta.inputTokens,
        candidateCount: match.matches.length,
        changedTopSet: false,
      };
      if (reranked.meta.status === "unavailable" || reranked.meta.status === "error") {
        outcome = "degraded_provider_fallback";
      } else if (reranked.scores) {
        match.matches = match.matches
          .map((m) => ({
            ...m,
            score: Number((m.score + (reranked.scores!.get(m.node.uid) ?? 0) * 3).toFixed(2)),
          }))
          .sort((a, b) => b.score - a.score);
        const afterOrder = match.matches.map((m) => m.node.uid).join(",");
        semantic.changedTopSet = beforeOrder !== afterOrder;
      }
    } else {
      semantic = { status: "skipped", reason: match.dormant ? "routing_disabled" : "single_or_rerank_disabled" };
    }
  }

  return {
    match,
    trace: {
      traceId,
      strategy,
      outcome,
      durationMs: Math.round(performance.now() - start),
      eligibleDomains,
      rankings: buildRankings(match.matches),
      ...(semantic ? { semantic } : {}),
    },
  };
}

export async function runSelection(
  graph: CompiledGraph,
  prompt: string,
  config: ResolvedBuzzwordsConfig,
): Promise<MatchResult> {
  return (await runSelectionWithTrace(graph, prompt, config)).match;
}

export function formatSelection(
  match: MatchResult,
  config: ResolvedBuzzwordsConfig,
): string {
  return formatMicroChecklist(match, {
    maxItems: config.selection.maxChecklistItems,
    maxTokens: config.selection.maxInjectedTokens,
    softOverflowPct: config.selection.softOverflowPct,
    hardMaxTokens: config.selection.hardMaxTokens,
    detailLevel: config.selection.detailLevel,
  });
}
