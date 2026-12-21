import { formatMicroChecklist } from "../checklist/formatter.js";
import {
  rerankCandidatesWithDecision,
  routeDomainsWithDecision,
} from "../decision/gemini-decision.js";
import { matchQuery, type MatchResult } from "./matcher.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import type { CompiledGraph } from "../schemas/graph.js";

/**
 * Shared selection pipeline used by both `UserPromptSubmit` hook and `cli.ts match`
 * so dry-run previews match live hook behavior (including optional `gemini-decision-2`
 * semantic routing and re-ranking, failing open to Tier 0 deterministic).
 */
export async function runSelection(
  graph: CompiledGraph,
  prompt: string,
  config: ResolvedBuzzwordsConfig,
): Promise<MatchResult> {
  const match = matchQuery(graph, prompt, {
    maxItems: config.selection.maxChecklistItems,
    minScore: config.selection.minScore,
    includeDomains: config.selection.includeDomains,
    excludeDomains: config.selection.excludeDomains,
    includeExperimental: config.selection.includeExperimental,
  });

  if (!config.decision.enabled) return match;

  if (match.dormant && config.decision.useFor.routing) {
    const excludeSet = new Set(config.selection.excludeDomains.map((d) => d.toLowerCase()));
    const includeSet = new Set(config.selection.includeDomains.map((d) => d.toLowerCase()));
    const candidateDomains = graph.domains.filter((d) => {
      const k = d.id.toLowerCase();
      if (includeSet.size > 0 && !includeSet.has(k)) return false;
      return !excludeSet.has(k);
    });
    const routedDomains = await routeDomainsWithDecision(
      config.decision,
      prompt,
      candidateDomains,
    );
    if (routedDomains && routedDomains.length > 0) {
      const routedSet = new Set(routedDomains);
      const fallbackNodes = graph.nodes
        .filter(
          (n) =>
            routedSet.has(n.domain) &&
            n.type === "entry" &&
            n.status === "active" &&
            n.priority === "always",
        )
        .slice(0, config.selection.maxChecklistItems);
      if (fallbackNodes.length > 0) {
        match.matches = fallbackNodes.map((node) => ({
          node,
          score: 1,
          reasons: [`gemini-decision-2:domain:${node.domain}`],
        }));
        match.coveredDomains = [...new Set(fallbackNodes.map((n) => n.domain))].sort();
        match.dormant = false;
      }
    }
  } else if (!match.dormant && config.decision.useFor.reranking && match.matches.length > 1) {
    const scores = await rerankCandidatesWithDecision(
      config.decision,
      prompt,
      match.matches.map((m) => m.node),
    );
    if (scores) {
      match.matches = match.matches
        .map((m) => ({
          ...m,
          score: Number((m.score + (scores.get(m.node.uid) ?? 0) * 3).toFixed(2)),
        }))
        .sort((a, b) => b.score - a.score);
    }
  }

  return match;
}

export function formatSelection(
  match: MatchResult,
  config: ResolvedBuzzwordsConfig,
): string {
  return formatMicroChecklist(match, {
    maxItems: config.selection.maxChecklistItems,
    maxTokens: config.selection.maxInjectedTokens,
  });
}
