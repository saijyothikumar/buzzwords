import { tokenizeText } from "../graph/compiler.js";
import type { CompiledGraph, GraphNode } from "../schemas/graph.js";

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
      excluded.push({ domain: dom.id, reason: `negative trigger "${negHit}"` });
      continue;
    }
    activeDomains.add(dom.id);
  }

  // Score candidate UIDs via inverted index
  const candidateScores = new Map<string, { score: number; reasons: Set<string> }>();
  const bump = (uid: string, delta: number, reason: string) => {
    let entry = candidateScores.get(uid);
    if (!entry) {
      entry = { score: 0, reasons: new Set() };
      candidateScores.set(uid, entry);
    }
    entry.score += delta;
    entry.reasons.add(reason);
  };

  for (const tok of tokens) {
    const uids = graph.invertedIndex[tok];
    if (!uids) continue;
    for (const uid of uids) {
      bump(uid, 1, `token:${tok}`);
    }
  }

  // Exact alias / name / ID / domain-trigger boosts
  for (const dom of graph.domains) {
    if (!activeDomains.has(dom.id)) continue;
    for (const trigger of dom.triggers) {
      if (trigger.length >= 3 && matchesPhrase(queryLower, trigger)) {
        for (const uid of graph.invertedIndex[dom.id.toLowerCase()] ?? []) {
          bump(uid, 0.8, `domain-trigger:${trigger}`);
        }
      }
    }
  }

  const nodeByUid = new Map(graph.nodes.map((n) => [n.uid, n]));
  const scored: ScoredMatch[] = [];

  for (const [uid, hit] of candidateScores.entries()) {
    const node = nodeByUid.get(uid);
    if (!node) continue;
    if (!activeDomains.has(node.domain)) continue;
    if (node.status === "parked" || node.status === "deprecated") continue;
    if (node.status === "experimental" && !includeExperimental) continue;
    if (!includeFamilies && (node.type === "family" || node.type === "entrypoint" || node.type === "index")) {
      continue;
    }

    let total = hit.score;
    if (node.id && matchesPhrase(queryLower, node.id)) {
      total += 5;
      hit.reasons.add(`exact-id:${node.id}`);
    }
    if (matchesPhrase(queryLower, node.name)) {
      total += 2.5;
      hit.reasons.add(`exact-name:${node.name}`);
    }
    for (const alias of node.aliases) {
      if (matchesPhrase(queryLower, alias)) {
        total += 2;
        hit.reasons.add(`alias:${alias}`);
      }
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
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.node.uid.localeCompare(b.node.uid);
  });

  const matches = scored.slice(0, maxItems);
  const coveredDomains = [...new Set(matches.map((m) => m.node.domain))].sort();

  // Compute required family minimums for matched items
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

  // Missing-category heuristic: query tokens not covered by matched entries OR domain triggers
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
    (t) => !coveredTokens.has(t) && t.length >= 4 && !(graph.invertedIndex[t]?.length),
  );

  return {
    query,
    tokens,
    dormant: matches.length === 0,
    matches,
    coveredDomains,
    missingCategories: missingCategories.slice(0, 8),
    excluded,
    requiredMinimums: [...minimumsSet].sort(),
  };
}
