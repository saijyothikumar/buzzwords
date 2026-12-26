import { tokenizeText } from "../graph/compiler.js";
import type { CompiledGraph, GraphEdge, GraphNode } from "../schemas/graph.js";

export interface MatchOptions {
  maxItems?: number;
  minScore?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
  includeExperimental?: boolean;
  includeFamilies?: boolean;
  facets?: Record<string, string[]>;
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
  entryMinimums?: Record<string, string[]>;
}

const ACTIONABLE_EDGE_TYPES = new Set(["depends-on", "conflicts", "supersedes", "distinct-from"]);

export function attachRelatedEdges(graph: CompiledGraph, matches: ScoredMatch[]): void {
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
}

export function computeEntryAndRequiredMinimums(
  graph: CompiledGraph,
  matches: ScoredMatch[],
): { requiredMinimums: string[]; entryMinimums: Record<string, string[]> } {
  const familyNodes = new Map(
    graph.nodes.filter((n) => n.type === "family").map((n) => [`${n.domain}:${n.slug}`, n]),
  );
  const finalMinimumsSet = new Set<string>();
  const entryMinimums: Record<string, string[]> = {};
  for (const m of matches) {
    if (!m.node.family) continue;
    const fam = familyNodes.get(`${m.node.domain}:${m.node.family}`);
    if (fam && fam.minimums.length > 0) {
      entryMinimums[m.node.uid] = [...fam.minimums];
      for (const minRef of fam.minimums) finalMinimumsSet.add(minRef);
    }
  }
  return { requiredMinimums: [...finalMinimumsSet].sort(), entryMinimums };
}

export function promoteFamilyMinimums(
  graph: CompiledGraph,
  matches: ScoredMatch[],
  isEligibleNode: (node: GraphNode) => boolean,
  minScore: number,
  shouldPromote: (m: ScoredMatch) => boolean = () => true,
): ScoredMatch[] {
  const nodeByUid = new Map(graph.nodes.map((n) => [n.uid, n]));
  const familyNodes = new Map(
    graph.nodes.filter((n) => n.type === "family").map((n) => [`${n.domain}:${n.slug}`, n]),
  );
  const existingUids = new Set(matches.map((s) => s.node.uid));
  const promoted: ScoredMatch[] = [];

  for (const m of matches) {
    if (!m.node.family || !shouldPromote(m)) continue;
    const fam = familyNodes.get(`${m.node.domain}:${m.node.family}`);
    if (!fam) continue;
    for (const minRef of fam.minimums) {
      const minNode =
        nodeByUid.get(`${m.node.domain}:${minRef}`) ??
        graph.nodes.find((n) => n.domain === m.node.domain && (n.id === minRef || n.slug === minRef));
      if (minNode && isEligibleNode(minNode) && !existingUids.has(minNode.uid)) {
        existingUids.add(minNode.uid);
        promoted.push({
          node: minNode,
          score: Number(Math.max(minScore, m.score - 0.1).toFixed(2)),
          reasons: [`family-minimum:${fam.slug}`],
        });
      }
    }
  }
  return promoted;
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

export function matchesBoundaryPhrase(queryLower: string, phrase: string): boolean {
  const p = phrase.trim().toLowerCase();
  if (!p) return false;
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9_-])${escaped}(?:$|[^a-z0-9_-])`).test(queryLower);
}

export function matchesNamePhrase(queryLower: string, name: string): boolean {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  if (matchesBoundaryPhrase(queryLower, normalized)) return true;
  if (normalized.includes("-")) {
    return matchesBoundaryPhrase(queryLower, normalized.replace(/-+/g, " "));
  }
  return false;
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
    facets,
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
    const negHit = dom.negativeTriggers.find((nt) => matchesBoundaryPhrase(queryLower, nt));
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
    kind: "token" | "exact" | "signal" | "facet" | "trigger" | "minimum" = "token",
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
    for (const signal of node.signals ?? []) {
      if (matchesBoundaryPhrase(queryLower, signal)) {
        bump(node.uid, 1.25, `signal:${signal}`, "signal");
      }
    }
  }

  if (facets) {
    for (const [facetKey, vals] of Object.entries(facets)) {
      const normKey = facetKey.trim().toLowerCase();
      for (const v of vals) {
        const normVal = v.trim().toLowerCase();
        if (!normVal) continue;
        for (const uid of lookupIndex(graph.invertedIndex, `${normKey}:${normVal}`)) {
          bump(uid, 0.75, `facet:${normKey}:${normVal}`, "facet");
        }
      }
    }
  }

  const nodeByUid = new Map(graph.nodes.map((n) => [n.uid, n]));

  for (const dom of graph.domains) {
    if (!activeDomains.has(dom.id)) continue;
    for (const trigger of dom.triggers) {
      if (trigger.length >= 3 && matchesBoundaryPhrase(queryLower, trigger)) {
        for (const node of graph.nodes) {
          if (node.domain === dom.id && candidateScores.has(node.uid)) {
            bump(node.uid, 0.5, `domain-trigger:${trigger}`, "trigger");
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
  const evidenceMeta = new Map<string, { tokenHits: number; hasExact: boolean; evidenceScore: number }>();

  for (const [uid, hit] of candidateScores.entries()) {
    const node = nodeByUid.get(uid);
    if (!node || !isEligibleNode(node)) continue;

    let evidenceScore = hit.score;
    let hasExact = hit.hasExactEvidence;
    if (matchesNamePhrase(queryLower, node.name)) {
      evidenceScore += 2.5;
      hit.reasons.add(`exact-name:${node.name}`);
      hasExact = true;
    }

    if (node.priority === "niche" && !hasExact) continue;

    if (softNegativeDomains.has(node.domain)) {
      if (!hasExact && hit.tokenHits < 2) continue;
      evidenceScore -= 1.0;
    }

    if (evidenceScore < minScore) continue;

    let total = evidenceScore + PRIORITY_BONUS[node.priority];
    if (node.applicability) {
      total += APPLICABILITY_BONUS[node.applicability] ?? 0;
    }

    scored.push({
      node,
      score: Number(total.toFixed(2)),
      reasons: [...hit.reasons],
    });
    evidenceMeta.set(node.uid, { tokenHits: hit.tokenHits, hasExact, evidenceScore });
    domainsWithSurvivingMatch.add(node.domain);
  }

  for (const [domId, negHit] of softNegativeDomains.entries()) {
    if (!domainsWithSurvivingMatch.has(domId)) {
      excluded.push({ domain: domId, reason: `negative trigger "${negHit}"` });
    }
  }

  const promotedMinimums = promoteFamilyMinimums(
    graph,
    scored,
    isEligibleNode,
    minScore,
    (m) => {
      const ev = evidenceMeta.get(m.node.uid);
      return Boolean(ev && (ev.hasExact || ev.tokenHits >= 2 || ev.evidenceScore >= 1.5));
    },
  );
  scored.push(...promotedMinimums);

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.node.uid.localeCompare(b.node.uid);
  });

  const matches = scored.slice(0, maxItems);
  const coveredDomains = [...new Set(matches.map((m) => m.node.domain))].sort();
  attachRelatedEdges(graph, matches);
  const { requiredMinimums, entryMinimums } = computeEntryAndRequiredMinimums(graph, matches);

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
    requiredMinimums,
    entryMinimums,
  };
}
