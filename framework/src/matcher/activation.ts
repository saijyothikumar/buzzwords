import type { CompiledGraph, GraphEdge, GraphNode } from "../schemas/graph.js";
import type { MatchResult, ScoredMatch } from "./matcher.js";
import type { RankedCandidate } from "./rankers.js";
import { GENERIC_FILLER_TERMS, lightSingular } from "./tokenize.js";

export type ActivationOutcome = "qualified" | "uncertain" | "abstain";

export type ActivationReason =
  | "exact_match"
  | "alias_or_signal"
  | "proximity_cooccurrence"
  | "multi_term_evidence"
  | "quoted_meta_ref"
  | "negated_clause"
  | "niche_requires_exact"
  | "prose_only"
  | "generic_only"
  | "weak_single_term"
  | "domain_soft_negative"
  | "below_threshold";

export interface ActivationDecision {
  candidate: RankedCandidate;
  outcome: ActivationOutcome;
  reason: ActivationReason;
}

export interface ActivationPolicyOptions {
  mode?: "auto" | "manual";
  minScore?: number;
  maxItems?: number;
  /** Minimum score for Tier-3 multi-term non-phrase activation (BM25F scale). */
  multiTermMinScore?: number;
  /** Minimum score for proximity-backed co-occurrence activation (BM25F scale). */
  proximityMinScore?: number;
}

function isSubstantiveTerm(term: string): boolean {
  const clean = term.toLowerCase();
  return !GENERIC_FILLER_TERMS.has(clean) && !GENERIC_FILLER_TERMS.has(lightSingular(clean));
}

export function evaluateActivation(
  candidate: RankedCandidate,
  options: ActivationPolicyOptions = {},
): ActivationDecision {
  const {
    mode = "auto",
    multiTermMinScore = 4.0,
    proximityMinScore = 2.0,
  } = options;
  const ev = candidate.evidence;
  const node = candidate.node;

  // Manual explicit lookup keeps high recall for discovery/inspection
  if (mode === "manual") {
    return { candidate, outcome: "qualified", reason: ev.exactUid || ev.exactId || ev.exactName ? "exact_match" : "multi_term_evidence" };
  }

  // Hard meta-reference & negation guards (never auto-inject quoted glossary questions or negated clauses)
  if (ev.isQuotedMetaRef) {
    return { candidate, outcome: "uncertain", reason: "quoted_meta_ref" };
  }
  if (ev.clauseNegated) {
    return { candidate, outcome: "abstain", reason: "negated_clause" };
  }

  // Niche entries require explicit exact reference (ID/UID/name/alias)
  const hasExactRef = ev.exactUid || ev.exactId || ev.exactName;
  const hasAliasOrSignal = ev.matchedAliases.length > 0 || ev.matchedSignals.length > 0;
  if (node.priority === "niche" && !hasExactRef && ev.matchedAliases.length === 0) {
    return { candidate, outcome: "uncertain", reason: "niche_requires_exact" };
  }

  // Tier 1: exact UID / ID / name
  if (hasExactRef) {
    return { candidate, outcome: "qualified", reason: "exact_match" };
  }

  // Tier 2: explicit alias or diagnostic signal phrase
  if (hasAliasOrSignal) {
    return { candidate, outcome: "qualified", reason: "alias_or_signal" };
  }

  // Count distinct non-filler terms in strong/summary fields (never let prose-only tokens auto-activate)
  const strongSubstantive = [...new Set([...ev.strongFieldTerms, ...ev.summaryTerms].filter(isSubstantiveTerm))];
  if (strongSubstantive.length === 0) {
    if (ev.proseOnlyTerms.length > 0) {
      return { candidate, outcome: "uncertain", reason: "prose_only" };
    }
    return { candidate, outcome: "abstain", reason: "generic_only" };
  }

  // Tier 3a: ordered/window phrase proximity co-occurrence
  if (ev.proximityScore >= 0.5 && candidate.rankScore >= proximityMinScore) {
    return { candidate, outcome: "qualified", reason: "proximity_cooccurrence" };
  }

  // Tier 3b: >= 2 distinct substantive terms co-occurring in strong/summary fields
  if (strongSubstantive.length >= 2 && candidate.rankScore >= multiTermMinScore) {
    return { candidate, outcome: "qualified", reason: "multi_term_evidence" };
  }

  // Tier 3c: Domain trigger + at least one INDEPENDENT high-IDF substantive strong-field term
  // (the strong term must NOT merely repeat the domain trigger word itself)
  const triggerTokens = new Set<string>();
  for (const tr of ev.matchedDomainTriggers ?? []) {
    for (const part of tr.toLowerCase().split(/[^a-z0-9_-]+/)) {
      if (part.length >= 2) {
        triggerTokens.add(part);
        triggerTokens.add(lightSingular(part));
      }
    }
  }
  const hasIndependentStrongTerm = ev.strongFieldTerms.some(
    (t) =>
      isSubstantiveTerm(t) &&
      !triggerTokens.has(t.toLowerCase()) &&
      !triggerTokens.has(lightSingular(t.toLowerCase())),
  );
  if (
    ev.domainTriggerHit &&
    hasIndependentStrongTerm &&
    ev.topIdf >= 2.0 &&
    candidate.rankScore >= (multiTermMinScore <= 2.5 ? 2.0 : 2.3)
  ) {
    return { candidate, outcome: "qualified", reason: "multi_term_evidence" };
  }

  // Tier 3d: High-IDF strong-field match on tiny corpora (< 12 nodes)
  if (multiTermMinScore <= 1.5 && ev.strongFieldTerms.some(isSubstantiveTerm) && candidate.rankScore >= 1.5 && ev.topIdf >= 1.0) {
    return { candidate, outcome: "qualified", reason: "multi_term_evidence" };
  }

  // Single weak term stays discoverable for manual lookup, never auto-injected
  if (strongSubstantive.length === 1) {
    return { candidate, outcome: "uncertain", reason: "weak_single_term" };
  }

  return { candidate, outcome: "abstain", reason: "below_threshold" };
}

const ACTIONABLE_EDGE_TYPES = new Set<GraphEdge["type"]>([
  "depends-on",
  "conflicts",
  "supersedes",
  "minimum-of",
]);

const PRIORITY_TIE_ORDER: Record<GraphNode["priority"], number> = {
  always: 3,
  situational: 2,
  niche: 1,
};

/**
 * Promote family minimums strictly from already-qualified anchors (never from rejected/uncertain candidates).
 */
export function buildMatchResultFromActivation(
  graph: CompiledGraph,
  query: string,
  decisions: ActivationDecision[],
  options: {
    maxItems?: number;
    excluded?: Array<{ domain: string; reason: string }>;
    isEligibleNode?: (node: GraphNode) => boolean;
  } = {},
): MatchResult {
  const maxItems = options.maxItems ?? 10;
  const nodeByUid = new Map(graph.nodes.map((n) => [n.uid, n]));
  const qualifiedDecisions = decisions.filter((d) => d.outcome === "qualified");
  const rejectedUids = new Set(decisions.filter((d) => d.outcome === "abstain").map((d) => d.candidate.node.uid));

  const scored: ScoredMatch[] = qualifiedDecisions.map((d) => ({
    node: d.candidate.node,
    score: d.candidate.rankScore,
    reasons: [...d.candidate.reasons, `activate:${d.reason}`],
  }));

  // Promote required family minimums (direct AND via belongs-to family) & dependencies
  // strictly for qualified anchors (never reintroduce explicitly abstained items)
  const presentUids = new Set(scored.map((s) => s.node.uid));
  const familyUidsByAnchor = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.type === "belongs-to") {
      const list = familyUidsByAnchor.get(edge.from) ?? [];
      list.push(edge.to);
      familyUidsByAnchor.set(edge.from, list);
    }
  }
  const promoted: ScoredMatch[] = [];
  for (const anchor of scored) {
    const families = familyUidsByAnchor.get(anchor.node.uid) ?? [];
    for (const edge of graph.edges) {
      let targetUid: string | null = null;
      let reasonTag = "";
      if (
        edge.type === "minimum-of" &&
        (edge.to === anchor.node.uid || families.includes(edge.to))
      ) {
        targetUid = edge.from;
        reasonTag = `minimum-of:${anchor.node.uid}`;
      } else if (edge.type === "depends-on" && edge.from === anchor.node.uid) {
        targetUid = edge.to;
        reasonTag = `depends-on:${anchor.node.uid}`;
      }
      if (!targetUid || presentUids.has(targetUid) || rejectedUids.has(targetUid)) continue;
      const depNode = nodeByUid.get(targetUid);
      if (!depNode || depNode.status === "parked" || depNode.status === "deprecated") continue;
      if (options.isEligibleNode && !options.isEligibleNode(depNode)) continue;
      presentUids.add(targetUid);
      promoted.push({
        node: depNode,
        score: Math.max(0.5, Number((anchor.score - 0.1).toFixed(3))),
        reasons: [reasonTag],
      });
    }
  }
  scored.push(...promoted);

  // Importance breaks ties AFTER qualification (never independently triggers injection!)
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const pa = PRIORITY_TIE_ORDER[a.node.priority];
    const pb = PRIORITY_TIE_ORDER[b.node.priority];
    if (pb !== pa) return pb - pa;
    return a.node.uid.localeCompare(b.node.uid);
  });

  const matches = scored.slice(0, maxItems);
  const selectedSet = new Set(matches.map((m) => m.node.uid));

  // Attach actionable edges for delivery context
  for (const m of matches) {
    const rel = graph.edges.filter(
      (e) => e.from === m.node.uid && ACTIONABLE_EDGE_TYPES.has(e.type) && selectedSet.has(e.to),
    );
    if (rel.length > 0) m.relatedEdges = rel;
  }

  const requiredMinimums = new Set<string>();
  const entryMinimums: Record<string, string[]> = {};
  for (const m of matches) {
    const families = familyUidsByAnchor.get(m.node.uid) ?? [];
    const mins = new Set<string>();
    for (const edge of graph.edges) {
      if (edge.type === "minimum-of" && (edge.to === m.node.uid || families.includes(edge.to))) {
        const minNode = nodeByUid.get(edge.from);
        if (minNode) {
          const label = minNode.id ?? minNode.slug;
          mins.add(label);
          requiredMinimums.add(label);
        }
      }
    }
    if (mins.size > 0) entryMinimums[m.node.uid] = [...mins].sort();
  }

  const coveredDomains = [...new Set(matches.map((m) => m.node.domain))].sort();
  return {
    query,
    tokens: [],
    dormant: matches.length === 0,
    matches,
    coveredDomains,
    missingCategories: [],
    excluded: options.excluded ?? [],
    requiredMinimums: [...requiredMinimums].sort(),
    entryMinimums,
  };
}
