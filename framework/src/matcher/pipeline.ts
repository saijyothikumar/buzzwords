import { formatMicroChecklist } from "../checklist/formatter.js";
import {
  rerankCandidatesWithDecisionDetailed,
  scoreEntriesWithDecisionDetailed,
} from "../decision/gemini-decision.js";
import { buildMatchResultFromActivation, evaluateActivation } from "./activation.js";
import {
  attachRelatedEdges,
  computeEntryAndRequiredMinimums,
  matchesBoundaryPhrase,
  matchQuery,
  promoteFamilyMinimums,
  type MatchResult,
} from "./matcher.js";
import { rankCandidates } from "./rankers.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import type { CompiledGraph, GraphNode } from "../schemas/graph.js";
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
  candidateUids: string[];
  rankings: RankingTuple[];
  semantic?: SemanticTraceMeta;
}

export interface SelectionWithTrace {
  match: MatchResult;
  trace: SelectionTrace;
}

function buildRankings(matches: MatchResult["matches"]): RankingTuple[] {
  return matches.slice(0, 15).map((m, idx) => [
    m.node.uid,
    idx + 1,
    m.score,
    sanitizeReasonCode(m.reasons[0]),
  ]);
}

function diffSets(before: string[], after: string[]): { changedMembership: boolean; changedOrder: boolean } {
  const bSet = new Set(before);
  const aSet = new Set(after);
  const changedMembership = before.length !== after.length || [...bSet].some((id) => !aSet.has(id));
  const changedOrder = before.join(",") !== after.join(",");
  return { changedMembership, changedOrder };
}

export interface RunSelectionOptions {
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  mode?: "auto" | "manual";
}

export async function runSelectionWithTrace(
  graph: CompiledGraph,
  prompt: string,
  config: ResolvedBuzzwordsConfig,
  facets?: Record<string, string[]>,
  opts: RunSelectionOptions = {},
): Promise<SelectionWithTrace> {
  const start = performance.now();
  const traceId = createTraceId();
  const fetchImpl = opts.fetchImpl ?? fetch;
  const env = opts.env ?? process.env;
  const mode = opts.mode ?? "auto";
  const rerankActive = config.decision.enabled && config.decision.useFor.reranking;
  const maxItems = config.selection.maxChecklistItems;
  const discoveryMaxItems = rerankActive
    ? Math.max(maxItems, config.decision.rerankPoolSize ?? 50)
    : maxItems;

  let match: MatchResult;
  let candidateUids: string[] = [];
  let metaRefAbstainedUids = new Set<string>();
  const includeSet = new Set(config.selection.includeDomains.map((d) => d.toLowerCase()));
  const excludeSet = new Set(config.selection.excludeDomains.map((d) => d.toLowerCase()));
  const preExcludedSet = new Set<string>();
  for (const dom of graph.domains) {
    const dk = dom.id.toLowerCase();
    if ((includeSet.size > 0 && !includeSet.has(dk)) || excludeSet.has(dk)) {
      preExcludedSet.add(dk);
    }
  }
  const isNodeEligibleBase = (n: GraphNode): boolean =>
    !preExcludedSet.has(n.domain.toLowerCase()) &&
    n.type !== "family" &&
    n.type !== "entrypoint" &&
    n.type !== "index" &&
    (n.status === "active" || (n.status === "experimental" && config.selection.includeExperimental));

  if (config.selection.strategy === "legacy") {
    match = matchQuery(graph, prompt, {
      maxItems: discoveryMaxItems,
      minScore: config.selection.minScore,
      includeDomains: config.selection.includeDomains,
      excludeDomains: config.selection.excludeDomains,
      includeExperimental: config.selection.includeExperimental,
      facets,
    });
    candidateUids = match.matches.map((m) => m.node.uid);
  } else {
    const ranked = rankCandidates(graph, prompt, {
      ranker: "bm25f",
      includeDomains: config.selection.includeDomains,
      excludeDomains: config.selection.excludeDomains,
      includeExperimental: config.selection.includeExperimental,
      facets,
      candidateLimit: Math.max(discoveryMaxItems * 3, 30),
    });
    candidateUids = ranked.map((c) => c.node.uid);
    const excluded: Array<{ domain: string; reason: string }> = [];
    const queryLower = prompt.toLowerCase();
    const softNegByDomain = new Map<string, string>();
    for (const dom of graph.domains) {
      const dk = dom.id.toLowerCase();
      if (includeSet.size > 0 && !includeSet.has(dk)) {
        excluded.push({ domain: dom.id, reason: "not in includeDomains" });
      } else if (excludeSet.has(dk)) {
        excluded.push({ domain: dom.id, reason: "in excludeDomains" });
      } else {
        const negHit = dom.negativeTriggers.find((nt) => matchesBoundaryPhrase(queryLower, nt));
        if (negHit) softNegByDomain.set(dom.id, negHit);
      }
    }
    const decisions = ranked.map((c) => {
      const strongMulti =
        c.evidence.strongFieldTerms.length + c.evidence.summaryTerms.length >= 2 &&
        c.rankScore >= 2.0;
      const strongExact =
        c.evidence.exactUid ||
        c.evidence.exactId ||
        c.evidence.exactName ||
        c.evidence.matchedAliases.length > 0 ||
        c.evidence.matchedSignals.length > 0;
      if (softNegByDomain.has(c.node.domain) && !strongExact && !strongMulti) {
        return { candidate: c, outcome: "abstain" as const, reason: "domain_soft_negative" as const };
      }
      const decision = evaluateActivation(c, {
        mode,
        maxItems: discoveryMaxItems,
        multiTermMinScore: graph.nodes.length < 15 ? 2.0 : 4.0,
        proximityMinScore: graph.nodes.length < 15 ? 1.0 : 2.0,
      });
      if (
        mode === "auto" &&
        decision.outcome === "qualified" &&
        !c.evidence.exactUid &&
        !c.evidence.exactId &&
        c.rankScore < config.selection.minScore
      ) {
        return { candidate: c, outcome: "abstain" as const, reason: "below_threshold" as const };
      }
      return decision;
    });
    metaRefAbstainedUids = new Set(
      decisions.filter((d) => d.reason === "quoted_meta_ref").map((d) => d.candidate.node.uid),
    );
    match = buildMatchResultFromActivation(graph, prompt, decisions, {
      maxItems: discoveryMaxItems,
      excluded,
      isEligibleNode: (n) => isNodeEligibleBase(n) && !metaRefAbstainedUids.has(n.uid),
    });
    const activeDoms = new Set(match.matches.map((m) => m.node.domain));
    for (const [domId, negHit] of softNegByDomain.entries()) {
      if (!activeDoms.has(domId)) {
        match.excluded.push({ domain: domId, reason: `negative trigger "${negHit}"` });
      }
    }
  }

  const excludedSet = new Set(match.excluded.map((e) => e.domain.toLowerCase()));
  const eligibleDomains = graph.domains
    .map((d) => d.id)
    .filter((id) => !excludedSet.has(id.toLowerCase()));

  const isEligibleNode = (n: GraphNode): boolean =>
    !excludedSet.has(n.domain.toLowerCase()) &&
    !metaRefAbstainedUids.has(n.uid) &&
    n.type !== "family" &&
    n.type !== "entrypoint" &&
    n.type !== "index" &&
    (n.status === "active" || (n.status === "experimental" && config.selection.includeExperimental));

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
      const candidateEntries = graph.nodes.filter(isEligibleNode);
      if (candidateEntries.length > 0) {
        strategy = "hybrid-route";
        const scored = await scoreEntriesWithDecisionDetailed(
          config.decision,
          prompt,
          candidateEntries,
          fetchImpl,
          env,
          { maxCandidates: config.decision.maxRouteCandidates },
        );
        semantic = {
          status: scored.meta.status,
          reason: scored.meta.reason,
          model: config.decision.model,
          durationMs: scored.meta.durationMs,
          inputTokens: scored.meta.inputTokens,
          candidateCount: scored.meta.evaluatedCount ?? Math.min(candidateEntries.length, config.decision.maxRouteCandidates ?? 60),
          eligibleCount: scored.meta.eligibleCount ?? candidateEntries.length,
          evaluatedCount: scored.meta.evaluatedCount ?? 0,
          changedTopSet: false,
          changedMembership: false,
          changedOrder: false,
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
            .sort((a, b) => b.score - a.score);
          const promoted = promoteFamilyMinimums(graph, picked, isEligibleNode, config.selection.minScore);
          const finalMatches = [...picked, ...promoted]
            .sort((a, b) => b.score - a.score)
            .slice(0, maxItems);
          if (finalMatches.length > 0) {
            attachRelatedEdges(graph, finalMatches);
            const mins = computeEntryAndRequiredMinimums(graph, finalMatches);
            match.matches = finalMatches;
            match.coveredDomains = [...new Set(finalMatches.map((m) => m.node.domain))].sort();
            match.requiredMinimums = mins.requiredMinimums;
            match.entryMinimums = mins.entryMinimums;
            match.dormant = false;
            outcome = "selected";
            semantic.changedTopSet = true;
            semantic.changedMembership = true;
          }
        }
      } else {
        semantic = { status: "skipped", reason: "no_eligible_entries", eligibleCount: 0, evaluatedCount: 0 };
      }
    } else if (!match.dormant && config.decision.useFor.reranking && match.matches.length >= 1) {
      strategy = "hybrid-rerank";
      const beforeUids = match.matches.slice(0, maxItems).map((m) => m.node.uid);
      const reranked = await rerankCandidatesWithDecisionDetailed(
        config.decision,
        prompt,
        match.matches.map((m) => m.node),
        fetchImpl,
        env,
        { maxCandidates: config.decision.rerankPoolSize },
      );
      semantic = {
        status: reranked.meta.status,
        reason: reranked.meta.reason,
        model: config.decision.model,
        durationMs: reranked.meta.durationMs,
        inputTokens: reranked.meta.inputTokens,
        candidateCount: reranked.meta.evaluatedCount ?? match.matches.length,
        eligibleCount: reranked.meta.eligibleCount ?? match.matches.length,
        evaluatedCount: reranked.meta.evaluatedCount ?? 0,
        changedTopSet: false,
        changedMembership: false,
        changedOrder: false,
      };
      if (reranked.meta.status === "unavailable" || reranked.meta.status === "error") {
        outcome = "degraded_provider_fallback";
        match.matches = match.matches.slice(0, maxItems);
      } else if (reranked.scores) {
        const rejectThreshold = config.decision.rejectThreshold ?? 0.35;
        // Negative provider assessment REJECTS automatic candidate (never degrades into lexical injection!)
        const survivors = match.matches
          .filter((m) => {
            if (!reranked.scores!.has(m.node.uid)) return true; // no answer returned
            const prob = reranked.scores!.get(m.node.uid)!;
            return mode === "manual" || prob >= rejectThreshold;
          })
          .map((m) => {
            const prob = reranked.scores!.get(m.node.uid);
            return {
              ...m,
              score: Number((m.score + (prob ?? 0) * 3).toFixed(2)),
              reasons: prob !== undefined ? [...m.reasons, `semantic-rerank:${prob.toFixed(2)}`] : m.reasons,
            };
          })
          .sort((a, b) => b.score - a.score);
        match.matches = survivors.slice(0, maxItems);
        match.dormant = match.matches.length === 0;
        if (match.dormant) {
          outcome = "dormant_weak_evidence";
        }
        const mins = computeEntryAndRequiredMinimums(graph, match.matches);
        match.coveredDomains = [...new Set(match.matches.map((m) => m.node.domain))].sort();
        match.requiredMinimums = mins.requiredMinimums;
        match.entryMinimums = mins.entryMinimums;
        attachRelatedEdges(graph, match.matches);
        const afterUids = match.matches.map((m) => m.node.uid);
        const delta = diffSets(beforeUids, afterUids);
        semantic.changedMembership = delta.changedMembership;
        semantic.changedOrder = delta.changedOrder;
        semantic.changedTopSet = delta.changedMembership || delta.changedOrder;
      } else {
        match.matches = match.matches.slice(0, maxItems);
      }
    } else {
      match.matches = match.matches.slice(0, maxItems);
      semantic = { status: "skipped", reason: match.dormant ? "routing_disabled" : "rerank_disabled" };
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
      candidateUids,
      rankings: buildRankings(match.matches),
      ...(semantic ? { semantic } : {}),
    },
  };
}

export async function runSelection(
  graph: CompiledGraph,
  prompt: string,
  config: ResolvedBuzzwordsConfig,
  facets?: Record<string, string[]>,
  opts?: RunSelectionOptions,
): Promise<MatchResult> {
  return (await runSelectionWithTrace(graph, prompt, config, facets, opts)).match;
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
