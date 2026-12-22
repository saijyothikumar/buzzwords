import { tokenizeText } from "../graph/compiler.js";
import type { CompiledGraph, GraphEdge, GraphNode } from "../schemas/graph.js";

export interface MatchOptions {
  maxItems?: number;
  minScore?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
  includeExperimental?: boolean;
  includeFamilies?: boolean;
}

export interface ScoredMatch {
  node: GraphNode;
  score: number;
  reasons: string[];
  relatedEdges?: GraphEdge[];
}

export interface MatchResult {
  query: string;
  tokens: string[];
  dormant: boolean;
  matches: ScoredMatch[];
  coveredDomains: string[];
  missingCategories: string[];
  excluded: Array<{ domain: string; reason: string }>;
  requiredMinimums: string[];
}

const PRIORITY_BONUS: Record<GraphNode["priority"], number> = {
  always: 1.5,
  situational: 0.75,
  niche: 0,
};

const APPLICABILITY_BONUS: Record<string, number> = {
  mandatory: 1.25,
  recommended: 0.6,
  conditional: 0.4,
  optional: 0.1,
  exception: 0,
};

function matchesPhrase(queryLower: string, phrase: string): boolean {
  const p = phrase.trim().toLowerCase();
  if (!p) return false;
  return queryLower.includes(p);
}

function matchesBoundaryPhrase(queryLower: string, phrase: string): boolean {
  const p = phrase.trim().toLowerCase();
  if (!p) return false;
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9_-])${escaped}(?:$|[^a-z0-9_-])`).test(queryLower);
}

function lookupIndex(index: Record<string, string[]>, key: string): string[] {
  if (!Object.hasOwn(index, key)) return [];
  const val = index[key];
  return Array.isArray(val) ? val : [];
}

export function matchQuery(
  graph: CompiledGraph,
  query: string,
  options: MatchOptions = {},
): MatchResult {
  const {
    maxItems = 10,
    minScore = 1,
    includeDomains = [],
    excludeDomains = [],
    includeExperimental = false,
    includeFamilies = false,
  } = options;

  const queryLower = query.toLowerCase();
  const tokens = tokenizeText(query);
  const includeSet = new Set(includeDomains.map((d) => d.toLowerCase()));
  const excludeSet = new Set(excludeDomains.map((d) => d.toLowerCase()));
  const excluded: Array<{ domain: string; reason: string }> = [];
  const activeDomains = new Set<string>();
  const softNegativeDomains = new Map<string, string>();

  for (const dom of graph.domains) {
    const domKey = dom.id.toLowerCase();
    if (includeSet.size > 0 && !includeSet.has(domKey)) {
      excluded.push({ domain: dom.id, reason: "not in includeDomains" });
      continue;
    }
    if (excludeSet.has(domKey)) {
      excluded.push({ domain: dom.id, reason: "in excludeDomains" });
      continue;
    }
    const negHit = dom.negativeTriggers.find((nt) => matchesPhrase(queryLower, nt));
    if (negHit) {
      softNegativeDomains.set(dom.id, negHit);
    }
    activeDomains.add(dom.id);
  }

  const candidateScores = new Map<
    string,
    { score: number; reasons: Set<string>; tokenHits: number; hasExactEvidence: boolean }
  >();
  const bump = (
    uid: string,
    delta: number,
    reason: string,
    kind: "token" | "exact" | "trigger" | "minimum" = "token",
  ) => {
    let entry = candidateScores.get(uid);
    if (!entry) {
      entry = { score: 0, reasons: new Set(), tokenHits: 0, hasExactEvidence: false };
      candidateScores.set(uid, entry);
    }
    entry.score += delta;
    entry.reasons.add(reason);
    if (kind === "token") entry.tokenHits++;
    if (kind === "exact") entry.hasExactEvidence = true;
  };

  for (const tok of tokens) {
    for (const uid of lookupIndex(graph.invertedIndex, tok)) {
      bump(uid, 1, `token:${tok}`, "token");
    }
  }

  for (const node of graph.nodes) {
    if (!activeDomains.has(node.domain)) continue;
    if (matchesBoundaryPhrase(queryLower, node.uid)) {
      bump(node.uid, 5, `exact-uid:${node.uid}`, "exact");
    }
    if (node.id && matchesBoundaryPhrase(queryLower, node.id)) {
      bump(node.uid, 5, `exact-id:${node.id}`, "exact");
    }
    for (const alias of node.aliases) {
      if (matchesBoundaryPhrase(queryLower, alias)) {
        bump(node.uid, 2, `alias:${alias}`, "exact");
      }
    }
  }

  const nodeByUid = new Map(graph.nodes.map((n) => [n.uid, n]));

  for (const dom of graph.domains) {
    if (!activeDomains.has(dom.id)) continue;
    for (const trigger of dom.triggers) {
      if (trigger.length >= 3 && matchesPhrase(queryLower, trigger)) {
        for (const uid of lookupIndex(graph.invertedIndex, dom.id.toLowerCase())) {
          if (candidateScores.has(uid)) {
            bump(uid, 0.5, `domain-trigger:${trigger}`, "trigger");
          }
        }
      }
    }
  }

  const isEligibleNode = (node: GraphNode): boolean => {
    if (!activeDomains.has(node.domain)) return false;
    if (node.status === "parked" || node.status === "deprecated") return false;
    if (node.status === "experimental" && !includeExperimental) return false;
    if (!includeFamilies && (node.type === "family" || node.type === "entrypoint" || node.type === "index")) {
      return false;
    }
    return true;
  };

  const scored: ScoredMatch[] = [];
  const domainsWithSurvivingMatch = new Set<string>();

  for (const [uid, hit] of candidateScores.entries()) {
    const node = nodeByUid.get(uid);
    if (!node || !isEligibleNode(node)) continue;

    let total = hit.score;
    let hasExact = hit.hasExactEvidence;
    if (matchesPhrase(queryLower, node.name)) {
      total += 2.5;
      hit.reasons.add(`exact-name:${node.name}`);
      hasExact = true;
    }

    if (softNegativeDomains.has(node.domain)) {
      if (!hasExact && hit.tokenHits < 2) continue;
      total -= 1.0;
    }

    total += PRIORITY_BONUS[node.priority];
    if (node.applicability) {
      total += APPLICABILITY_BONUS[node.applicability] ?? 0;
    }

    if (total >= minScore) {
      scored.push({
        node,
        score: Number(total.toFixed(2)),
        reasons: [...hit.reasons],
      });
      domainsWithSurvivingMatch.add(node.domain);
    }
  }

  for (const [domId, negHit] of softNegativeDomains.entries()) {
    if (!domainsWithSurvivingMatch.has(domId)) {
      excluded.push({ domain: domId, reason: `negative trigger "${negHit}"` });
    }
  }

  const familyNodes = new Map(
    graph.nodes.filter((n) => n.type === "family").map((n) => [`${n.domain}:${n.slug}`, n]),
  );
  const scoredUids = new Set(scored.map((s) => s.node.uid));
  const promotedMinimums: ScoredMatch[] = [];
  const minimumsSet = new Set<string>();

  for (const m of scored) {
    if (!m.node.family) continue;
    const fam = familyNodes.get(`${m.node.domain}:${m.node.family}`);
    if (!fam) continue;
    for (const minRef of fam.minimums) {
      minimumsSet.add(minRef);
      const minNode =
        nodeByUid.get(`${m.node.domain}:${minRef}`) ??
        graph.nodes.find((n) => n.domain === m.node.domain && (n.id === minRef || n.slug === minRef));
      if (minNode && isEligibleNode(minNode) && !scoredUids.has(minNode.uid)) {
        scoredUids.add(minNode.uid);
        promotedMinimums.push({
          node: minNode,
          score: Number(Math.max(minScore, m.score - 0.1).toFixed(2)),
          reasons: [`family-minimum:${fam.slug}`],
        });
      }
    }
  }

  scored.push(...promotedMinimums);

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.node.uid.localeCompare(b.node.uid);
  });

  const matches = scored.slice(0, maxItems);
  const coveredDomains = [...new Set(matches.map((m) => m.node.domain))].sort();

  const ACTIONABLE_EDGE_TYPES = new Set(["depends-on", "conflicts", "supersedes", "distinct-from"]);
  const edgesBySource = new Map<string, GraphEdge[]>();
  for (const edge of graph.edges) {
    if (!ACTIONABLE_EDGE_TYPES.has(edge.type)) continue;
    const list = edgesBySource.get(edge.from) ?? [];
    list.push(edge);
    edgesBySource.set(edge.from, list);
  }
  for (const m of matches) {
    const rel = edgesBySource.get(m.node.uid);
    if (rel && rel.length > 0) m.relatedEdges = rel;
  }

  const finalMinimumsSet = new Set<string>();
  for (const m of matches) {
    if (!m.node.family) continue;
    const fam = familyNodes.get(`${m.node.domain}:${m.node.family}`);
    if (fam) {
      for (const minRef of fam.minimums) finalMinimumsSet.add(minRef);
    }
  }

  const coveredTokens = new Set<string>();
  for (const m of matches) {
    for (const r of m.reasons) {
      if (r.startsWith("token:")) coveredTokens.add(r.slice(6));
      if (r.startsWith("domain-trigger:")) {
        for (const t of tokenizeText(r.slice("domain-trigger:".length))) {
          coveredTokens.add(t);
        }
      }
    }
  }
  const missingCategories = tokens.filter(
    (t) => !coveredTokens.has(t) && t.length >= 4 && lookupIndex(graph.invertedIndex, t).length === 0,
  );

  return {
    query,
    tokens,
    dormant: matches.length === 0,
    matches,
    coveredDomains,
    missingCategories: missingCategories.slice(0, 8),
    excluded,
    requiredMinimums: [...finalMinimumsSet].sort(),
  };
}
