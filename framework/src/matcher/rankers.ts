import type { CompiledGraph, GraphNode } from "../schemas/graph.js";
import { matchesBoundaryPhrase, matchesNamePhrase } from "./matcher.js";
import {
  extractClauses,
  isClauseNegatedForTerms,
  isMetaReferenceQuery,
  lightSingular,
  phraseProximityScore,
  tokenizeLexical,
  tokenizeOrdered,
} from "./tokenize.js";

export type RankerId = "native-idf" | "bm25f";

export interface TypedEvidence {
  exactUid: boolean;
  exactId: boolean;
  exactName: boolean;
  matchedAliases: string[];
  matchedSignals: string[];
  matchedFacets: string[];
  phraseHits: number;
  proximityScore: number;
  strongFieldTerms: string[];
  summaryTerms: string[];
  proseOnlyTerms: string[];
  distinctStrongCount: number;
  topIdf: number;
  isQuotedMetaRef: boolean;
  clauseNegated: boolean;
  domainTriggerHit: boolean;
  matchedDomainTriggers: string[];
}

export interface RankedCandidate {
  node: GraphNode;
  rankScore: number;
  evidence: TypedEvidence;
  reasons: string[];
}

export type FieldName = "id" | "name" | "aliases" | "signals" | "summary" | "prose";

interface FieldDoc {
  uid: string;
  node: GraphNode;
  tf: Record<FieldName, Map<string, number>>;
  len: Record<FieldName, number>;
  allTerms: Set<string>;
}

export interface CorpusStats {
  docCount: number;
  df: Map<string, number>;
  avgLen: Record<FieldName, number>;
  docs: FieldDoc[];
  postings: Map<string, FieldDoc[]>;
  nodeByUid: Map<string, GraphNode>;
}

const FIELDS: FieldName[] = ["id", "name", "aliases", "signals", "summary", "prose"];

const FIELD_WEIGHTS_IDF: Record<FieldName, number> = {
  id: 5.0,
  aliases: 2.2,
  name: 2.0,
  signals: 2.4,
  summary: 1.0,
  prose: 0.3,
};

const FIELD_WEIGHTS_BM25F: Record<FieldName, number> = {
  id: 6.0,
  aliases: 4.5,
  name: 4.0,
  signals: 3.8,
  summary: 1.4,
  prose: 0.35,
};

const FIELD_B: Record<FieldName, number> = {
  id: 0.2,
  aliases: 0.4,
  name: 0.5,
  signals: 0.4,
  summary: 0.65,
  prose: 0.75,
};

const K1 = 1.2;

function addFieldTokens(map: Map<string, number>, text: string): number {
  const ordered = tokenizeOrdered(text).filter((t) => !t.isStop && !t.isNegation && t.term.length >= 3);
  for (const tok of ordered) {
    map.set(tok.term, (map.get(tok.term) ?? 0) + 1);
    const s = lightSingular(tok.term);
    if (s !== tok.term) map.set(s, (map.get(s) ?? 0) + 1);
  }
  return ordered.length;
}

const statsCache = new Map<string, CorpusStats>();
const STATS_CACHE_LIMIT = 4;

export function getCorpusStats(graph: CompiledGraph): CorpusStats {
  const cacheKey = `${graph.meta.sourceHash}:${graph.nodes.length}`;
  const hit = statsCache.get(cacheKey);
  if (hit) return hit;

  const docs: FieldDoc[] = [];
  const df = new Map<string, number>();
  const postings = new Map<string, FieldDoc[]>();
  const totalLen: Record<FieldName, number> = { id: 0, name: 0, aliases: 0, signals: 0, summary: 0, prose: 0 };
  const nodeByUid = new Map<string, GraphNode>();

  for (const node of graph.nodes) {
    nodeByUid.set(node.uid, node);
    const tf: Record<FieldName, Map<string, number>> = {
      id: new Map(),
      name: new Map(),
      aliases: new Map(),
      signals: new Map(),
      summary: new Map(),
      prose: new Map(),
    };
    const len: Record<FieldName, number> = { id: 0, name: 0, aliases: 0, signals: 0, summary: 0, prose: 0 };

    const idText = [node.uid, node.id ?? "", node.slug].join(" ");
    len.id += addFieldTokens(tf.id, idText);
    len.name += addFieldTokens(tf.name, node.name);
    for (const a of node.aliases) len.aliases += addFieldTokens(tf.aliases, a);
    for (const s of node.signals ?? []) len.signals += addFieldTokens(tf.signals, s);
    len.summary += addFieldTokens(tf.summary, node.summary);

    const proseParts: string[] = [];
    for (const f of [node.when, node.then, node.unless, node.problem, node.context, node.solution, node.outcome, node.measure, node.target]) {
      if (f) proseParts.push(f);
    }
    for (const it of node.items ?? []) proseParts.push(it.check);
    if (node.branches) proseParts.push(...node.branches.if, ...node.branches.then, ...node.branches.else);
    for (const tag of node.tags) proseParts.push(tag);
    len.prose += addFieldTokens(tf.prose, proseParts.join(" "));

    const allTerms = new Set<string>();
    for (const f of FIELDS) {
      totalLen[f] += len[f];
      for (const term of tf[f].keys()) allTerms.add(term);
    }
    const doc: FieldDoc = { uid: node.uid, node, tf, len, allTerms };
    for (const term of allTerms) {
      df.set(term, (df.get(term) ?? 0) + 1);
      const list = postings.get(term);
      if (list) list.push(doc);
      else postings.set(term, [doc]);
    }

    docs.push(doc);
  }

  const N = Math.max(1, docs.length);
  const avgLen: Record<FieldName, number> = {
    id: Math.max(1, totalLen.id / N),
    name: Math.max(1, totalLen.name / N),
    aliases: Math.max(1, totalLen.aliases / N),
    signals: Math.max(1, totalLen.signals / N),
    summary: Math.max(1, totalLen.summary / N),
    prose: Math.max(1, totalLen.prose / N),
  };

  const stats: CorpusStats = { docCount: docs.length, df, avgLen, docs, postings, nodeByUid };
  if (statsCache.size >= STATS_CACHE_LIMIT) {
    const oldest = statsCache.keys().next().value;
    if (oldest !== undefined) statsCache.delete(oldest);
  }
  statsCache.set(cacheKey, stats);
  return stats;
}

export function smoothIdf(docCount: number, df: number): number {
  return Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
}

export interface RankOptions {
  ranker: RankerId;
  includeDomains?: string[];
  excludeDomains?: string[];
  includeExperimental?: boolean;
  includeFamilies?: boolean;
  facets?: Record<string, string[]>;
  candidateLimit?: number;
}

export function rankCandidates(
  graph: CompiledGraph,
  query: string,
  options: RankOptions,
): RankedCandidate[] {
  const stats = getCorpusStats(graph);
  const queryLower = query.toLowerCase();
  const orderedQ = tokenizeOrdered(query);
  const lexicalQ = tokenizeLexical(query);
  const clauses = extractClauses(query);
  const includeSet = new Set((options.includeDomains ?? []).map((d) => d.toLowerCase()));
  const excludeSet = new Set((options.excludeDomains ?? []).map((d) => d.toLowerCase()));

  const activeDomains = new Set<string>();
  const domainTriggerHits = new Map<string, string[]>();
  const softNegDomains = new Set<string>();
  for (const dom of graph.domains) {
    const dk = dom.id.toLowerCase();
    if (includeSet.size > 0 && !includeSet.has(dk)) continue;
    if (excludeSet.has(dk)) continue;
    activeDomains.add(dom.id);
    const hitTriggers = dom.triggers.filter((tr) => tr.length >= 3 && matchesBoundaryPhrase(queryLower, tr));
    if (hitTriggers.length > 0) {
      domainTriggerHits.set(dom.id, hitTriggers);
    }
    if (dom.negativeTriggers.some((nt) => matchesBoundaryPhrase(queryLower, nt))) {
      softNegDomains.add(dom.id);
    }
  }

  // Build deduplicated query term set mapping singular variants back to canonical query token
  const qTerms: string[] = [];
  const seenQ = new Set<string>();
  for (const t of lexicalQ) {
    const canon = lightSingular(t);
    if (!seenQ.has(canon)) {
      seenQ.add(canon);
      qTerms.push(t);
    }
  }

  // Sparse posting-list candidate gathering (BM25S-style): avoid O(N) full scan on large corpora
  const candidateDocs = new Set<FieldDoc>();
  for (const t of qTerms) {
    const p1 = stats.postings.get(t);
    if (p1) for (const d of p1) candidateDocs.add(d);
    const s = lightSingular(t);
    if (s !== t) {
      const p2 = stats.postings.get(s);
      if (p2) for (const d of p2) candidateDocs.add(d);
    }
  }
  // Also include facet-matched docs when explicit facets are passed
  if (options.facets) {
    for (const [fk, vals] of Object.entries(options.facets)) {
      for (const v of vals) {
        const uids = graph.invertedIndex[`${fk.trim().toLowerCase()}:${v.trim().toLowerCase()}`];
        if (!uids) continue;
        for (const uid of uids) {
          const found = stats.docs.find((d) => d.uid === uid);
          if (found) candidateDocs.add(found);
        }
      }
    }
  }
  const iterDocs = stats.docCount <= 64 ? stats.docs : candidateDocs;

  const results: RankedCandidate[] = [];
  const fieldWeights = options.ranker === "bm25f" ? FIELD_WEIGHTS_BM25F : FIELD_WEIGHTS_IDF;

  for (const doc of iterDocs) {
    const node = doc.node;
    if (!activeDomains.has(node.domain)) continue;
    if (node.status === "parked" || node.status === "deprecated") continue;
    if (node.status === "experimental" && !options.includeExperimental) continue;
    if (!options.includeFamilies && (node.type === "family" || node.type === "entrypoint" || node.type === "index")) {
      continue;
    }

    const exactUid = matchesBoundaryPhrase(queryLower, node.uid);
    const exactId = Boolean(node.id && matchesBoundaryPhrase(queryLower, node.id));
    const exactName = matchesNamePhrase(queryLower, node.name);
    const matchedAliases = node.aliases.filter((a) => matchesBoundaryPhrase(queryLower, a));
    const matchedSignals = (node.signals ?? []).filter((s) => matchesBoundaryPhrase(queryLower, s));

    const matchedFacets: string[] = [];
    if (options.facets) {
      for (const [fk, vals] of Object.entries(options.facets)) {
        const nodeVals = node.facets[fk] ?? [];
        for (const v of vals) {
          if (nodeVals.some((nv) => nv.toLowerCase() === v.toLowerCase())) {
            matchedFacets.push(`${fk.toLowerCase()}:${v.toLowerCase()}`);
          }
        }
      }
    }

    // Track terms already accounted for by exact phrase/alias/signal/id matches to prevent double-counting
    const consumedTerms = new Set<string>();
    const consumeText = (t: string) => {
      for (const tok of tokenizeLexical(t)) {
        consumedTerms.add(tok);
        consumedTerms.add(lightSingular(tok));
      }
    };
    if (exactUid) consumeText(node.uid);
    if (exactId && node.id) consumeText(node.id);
    if (exactName) consumeText(node.name);
    for (const a of matchedAliases) consumeText(a);
    for (const s of matchedSignals) consumeText(s);

    let score = 0;
    const reasons: string[] = [];
    if (exactUid) {
      score += 6.0;
      reasons.push(`exact-uid:${node.uid}`);
    }
    if (exactId && node.id) {
      score += 5.5;
      reasons.push(`exact-id:${node.id}`);
    }
    if (exactName) {
      score += 3.5;
      reasons.push(`exact-name:${node.name}`);
    }
    for (const a of matchedAliases) {
      score += 3.0;
      reasons.push(`alias:${a}`);
    }
    for (const s of matchedSignals) {
      score += 3.2;
      reasons.push(`signal:${s}`);
    }
    for (const f of matchedFacets) {
      score += 0.75;
      reasons.push(`facet:${f}`);
    }

    // Phrase & proximity check over node signals, aliases, name, and summary
    let phraseHits = 0;
    let proximityScore = 0;
    for (const phrase of [...(node.signals ?? []), ...node.aliases, node.name]) {
      const p = phraseProximityScore(orderedQ, phrase, 6);
      if (p > 0) {
        phraseHits++;
        proximityScore = Math.max(proximityScore, p);
      }
    }
    if (proximityScore > 0) {
      const pBonus = Number((Math.min(2.0, proximityScore * 1.6)).toFixed(3));
      score += pBonus;
      reasons.push(`proximity:${pBonus}`);
    }

    // Lexical scoring (single observation per query term; best field or BM25F weighted TF)
    const strongFieldTerms: string[] = [];
    const summaryTerms: string[] = [];
    const proseOnlyTerms: string[] = [];
    let topIdf = 0;
    let lexSum = 0;

    for (const rawTerm of qTerms) {
      const sing = lightSingular(rawTerm);
      if (consumedTerms.has(rawTerm) || consumedTerms.has(sing)) continue;
      if (!doc.allTerms.has(rawTerm) && !doc.allTerms.has(sing)) continue;

      const dfVal = Math.max(stats.df.get(rawTerm) ?? 0, stats.df.get(sing) ?? 0);
      const idf = smoothIdf(stats.docCount, Math.max(1, dfVal));
      topIdf = Math.max(topIdf, idf);

      // Classify which field matched
      const inStrong = (["id", "aliases", "name", "signals"] as FieldName[]).some(
        (f) => doc.tf[f].has(rawTerm) || doc.tf[f].has(sing),
      );
      const inSummary = doc.tf.summary.has(rawTerm) || doc.tf.summary.has(sing);
      if (inStrong) strongFieldTerms.push(rawTerm);
      else if (inSummary) summaryTerms.push(rawTerm);
      else proseOnlyTerms.push(rawTerm);

      if (options.ranker === "bm25f") {
        let weightedTf = 0;
        for (const f of FIELDS) {
          const tfRaw = Math.max(doc.tf[f].get(rawTerm) ?? 0, doc.tf[f].get(sing) ?? 0);
          if (tfRaw === 0) continue;
          const b = FIELD_B[f];
          const norm = 1 - b + b * (doc.len[f] / stats.avgLen[f]);
          weightedTf += fieldWeights[f] * (tfRaw / norm);
        }
        const termScore = idf * (weightedTf / (K1 + weightedTf));
        lexSum += termScore;
      } else {
        // Native field-weighted IDF: take max field weight (no multi-field double count) + cap
        let bestW = 0;
        for (const f of FIELDS) {
          if (doc.tf[f].has(rawTerm) || doc.tf[f].has(sing)) {
            bestW = Math.max(bestW, fieldWeights[f]);
          }
        }
        lexSum += Math.min(3.5, bestW * idf * 0.55);
      }
      reasons.push(`term:${rawTerm}`);
    }

    // Cap lexical contribution to keep long prompts from swamping exact evidence
    score += Math.min(options.ranker === "bm25f" ? 12.0 : 10.0, lexSum);

    const hasAnyEvidence =
      exactUid ||
      exactId ||
      exactName ||
      matchedAliases.length > 0 ||
      matchedSignals.length > 0 ||
      matchedFacets.length > 0 ||
      phraseHits > 0 ||
      strongFieldTerms.length > 0 ||
      summaryTerms.length > 0 ||
      proseOnlyTerms.length > 0;

    if (!hasAnyEvidence) continue;

    // Soft negative domain penalty when no exact/strong signal
    if (softNegDomains.has(node.domain) && !exactUid && !exactId && matchedSignals.length === 0) {
      score -= 1.0;
    }

    const isQuotedMetaRef = Boolean(node.id && isMetaReferenceQuery(query, node.id.toLowerCase()));
    const checkTerms = [...strongFieldTerms, ...summaryTerms, ...proseOnlyTerms];
    const clauseNegated =
      !exactUid && !exactId && checkTerms.length > 0 && isClauseNegatedForTerms(clauses, checkTerms);

    const distinctStrongCount =
      strongFieldTerms.length +
      summaryTerms.length +
      (exactName ? 2 : 0) +
      matchedAliases.length +
      matchedSignals.length;

    results.push({
      node,
      rankScore: Number(score.toFixed(3)),
      reasons,
      evidence: {
        exactUid,
        exactId,
        exactName,
        matchedAliases,
        matchedSignals,
        matchedFacets,
        phraseHits,
        proximityScore,
        strongFieldTerms,
        summaryTerms,
        proseOnlyTerms,
        distinctStrongCount,
        topIdf: Number(topIdf.toFixed(3)),
        isQuotedMetaRef,
        clauseNegated,
        domainTriggerHit: domainTriggerHits.has(node.domain),
        matchedDomainTriggers: domainTriggerHits.get(node.domain) ?? [],
      },
    });
  }

  results.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    return a.node.uid.localeCompare(b.node.uid);
  });

  return options.candidateLimit ? results.slice(0, options.candidateLimit) : results;
}
