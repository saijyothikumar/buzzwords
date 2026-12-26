import { formatMicroChecklistDetailed, type FormatChecklistOptions } from "../checklist/formatter.js";
import { matchQuery, type MatchOptions, type MatchResult } from "../matcher/matcher.js";
import { runSelectionWithTrace } from "../matcher/pipeline.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import type { CompiledGraph } from "../schemas/graph.js";
import type { ProbeCase, ProbeSuite } from "../schemas/hooks.js";

export type EvalCaseStatus = "passed" | "failed" | "not_run";

export interface EvalCaseResult {
  id: string;
  category: string;
  requires: "lexical" | "semantic";
  status: EvalCaseStatus;
  passed: boolean;
  candidateUids?: string[];
  gotUids: string[];
  emittedUids: string[];
  deliveredFullUids: string[];
  deliveredReferenceUids: string[];
  noiseUids: string[];
  unjudgedUids: string[];
  nicheLeakUids: string[];
  missingDependencies: string[];
  estimatedTokens: number;
  reciprocalRank: number | null;
  ndcg: number | null;
  failures: string[];
  semanticStatus?: string;
}

export interface EvalBucketMetrics {
  total: number;
  passed: number;
  notRun: number;
  passRate: number | null;
}

export interface SemanticBreakdown {
  invokedPositive: number;
  invokedNegative: number;
  skipped: number;
  unavailable: number;
  error: number;
}

export interface EvalReport {
  suite: string;
  mode: "lexical" | "semantic";
  strategy?: "legacy" | "bm25f" | "semantic";
  all: EvalBucketMetrics;
  lexical: EvalBucketMetrics;
  semantic: EvalBucketMetrics;
  semanticBreakdown: SemanticBreakdown;
  expectedRecall: { hit: number; total: number; rate: number };
  selectedRecall?: { hit: number; total: number; rate: number };
  candidateRecallAtK: { hit: number; total: number; rate: number };
  emittedCoverage: { hit: number; total: number; rate: number };
  deliveredCoverage: { hit: number; total: number; rate: number };
  fullCoverage: { hit: number; total: number; rate: number };
  referenceCoverage: { hit: number; total: number; rate: number };
  selectedPrecision: { hit: number; total: number; rate: number | null };
  deliveredPrecision: { hit: number; total: number; rate: number | null };
  mrr: number | null;
  ndcg: number | null;
  mustAbstain: { total: number; falseActivations: number; rate: number | null };
  noise: { count: number; totalReturned: number; rate: number };
  unjudgedCount: number;
  tokenCost: { total: number; avgPerActive: number };
  nicheLeaks: number;
  missingDependencies: number;
  dormancyAccuracy: {
    correct: number;
    total: number;
    rate: number;
    expectedDormantCorrect: number;
    expectedDormantTotal: number;
    expectedNonDormantCorrect: number;
    expectedNonDormantTotal: number;
  };
  perCategory: Record<string, EvalBucketMetrics>;
  cases: EvalCaseResult[];
}

export interface EvalReportDiff {
  suite: string;
  strategyMismatch?: boolean;
  candidateRecallDelta: number;
  selectedRecallDelta: number;
  deliveredCoverageDelta: number;
  noiseRateDelta: number;
  mrrDelta: number | null;
  ndcgDelta: number | null;
  mustAbstainDelta: number;
  tokenTotalDelta: number;
  regressedCases: string[];
  improvedCases: string[];
}

function round4(value: number): number {
  return Number(value.toFixed(4));
}

function matchesExpectedRef(gotUids: string[], gotBareIds: string[], ref: string): boolean {
  return ref.includes(":") ? gotUids.includes(ref) : gotBareIds.includes(ref);
}

function toBucket(items: EvalCaseResult[]): EvalBucketMetrics {
  const notRun = items.filter((c) => c.status === "not_run").length;
  const executed = items.filter((c) => c.status !== "not_run");
  const passed = executed.filter((c) => c.passed).length;
  return {
    total: items.length,
    passed,
    notRun,
    passRate: executed.length > 0 ? round4(passed / executed.length) : null,
  };
}

function refMatchesEntry(uid: string, bare: string, refs: Set<string>): boolean {
  return refs.has(uid) || refs.has(bare);
}

function computeCaseIr(
  tc: ProbeCase,
  gotUids: string[],
  gotBareIds: string[],
): { rr: number | null; ndcg: number | null } {
  if (tc.expectInclude.length === 0) return { rr: null, ndcg: null };
  const requiredSet = new Set(tc.expectInclude);
  const acceptableSet = new Set(tc.acceptable);

  let rr = 0;
  let dcg = 0;
  for (let idx = 0; idx < gotUids.length; idx++) {
    const uid = gotUids[idx]!;
    const bare = gotBareIds[idx]!;
    const rel = refMatchesEntry(uid, bare, requiredSet)
      ? 2
      : refMatchesEntry(uid, bare, acceptableSet)
        ? 1
        : 0;
    if (rel === 2 && rr === 0) {
      rr = 1 / (idx + 1);
    }
    if (rel > 0) {
      dcg += (Math.pow(2, rel) - 1) / Math.log2(idx + 2);
    }
  }

  // Ideal DCG places all required entries (gain 3) ahead of acceptable entries (gain 1)
  const idealRels: number[] = [
    ...tc.expectInclude.map(() => 2),
    ...tc.acceptable.map(() => 1),
  ].slice(0, Math.max(gotUids.length, tc.expectInclude.length));
  let idcg = 0;
  for (let idx = 0; idx < idealRels.length; idx++) {
    const rel = idealRels[idx]!;
    idcg += (Math.pow(2, rel) - 1) / Math.log2(idx + 2);
  }
  return {
    rr: round4(rr),
    ndcg: idcg > 0 ? round4(dcg / idcg) : null,
  };
}

function scoreCase(
  graph: CompiledGraph,
  tc: ProbeCase,
  res: MatchResult,
  formatOpts: FormatChecklistOptions,
  semanticStatus?: string,
): EvalCaseResult {
  const id = tc.id ?? tc.name ?? "unnamed";
  const category = tc.category ?? tc.type ?? "general";
  const formatted = formatMicroChecklistDetailed(res, formatOpts);
  const gotUids = res.matches.map((m) => m.node.uid);
  const gotBareIds = res.matches.map((m) => m.node.id ?? m.node.slug);
  const emittedBareIds = formatted.emittedUids.map((u) => u.split(":").pop() ?? u);
  const failures: string[] = [];

  for (const inc of tc.expectInclude) {
    if (!matchesExpectedRef(gotUids, gotBareIds, inc)) failures.push(`missing:${inc}`);
    if (tc.requireDelivered && !matchesExpectedRef(formatted.emittedUids, emittedBareIds, inc)) {
      failures.push(`not_delivered:${inc}`);
    }
  }
  for (const exc of tc.expectExclude) {
    if (matchesExpectedRef(gotUids, gotBareIds, exc)) failures.push(`unexpected:${exc}`);
  }
  for (const min of tc.expectMinimums) {
    if (!res.requiredMinimums.includes(min)) failures.push(`missing_min:${min}`);
  }
  if (tc.expectDomains) {
    for (const dom of tc.expectDomains) {
      if (!res.coveredDomains.includes(dom)) failures.push(`missing_domain:${dom}`);
    }
  }
  if (tc.expectDormant !== undefined && res.dormant !== tc.expectDormant) {
    failures.push(`expected_dormant:${tc.expectDormant}`);
  }
  if (tc.mustAbstain && formatted.emittedUids.length > 0) {
    failures.push(`must_abstain_breach:${formatted.emittedUids.join(",")}`);
  }

  const allowed = new Set([...tc.expectInclude, ...tc.acceptable]);
  const unjudgedSet = new Set(tc.unjudged);
  const unjudgedUids: string[] = [];
  const noiseUids: string[] = [];
  for (const m of res.matches) {
    const bare = m.node.id ?? m.node.slug;
    if (refMatchesEntry(m.node.uid, bare, allowed)) continue;
    if (refMatchesEntry(m.node.uid, bare, unjudgedSet)) {
      unjudgedUids.push(m.node.uid);
    } else {
      noiseUids.push(m.node.uid);
    }
  }

  if (tc.maxNoise !== undefined && noiseUids.length > tc.maxNoise) {
    failures.push(`max_noise_exceeded:${noiseUids.length}>${tc.maxNoise}`);
  }

  const nicheLeakUids = res.matches
    .filter((m) => {
      if (m.node.priority !== "niche") return false;
      const bare = m.node.id ?? m.node.slug;
      return !tc.expectInclude.includes(m.node.uid) && !tc.expectInclude.includes(bare);
    })
    .map((m) => m.node.uid);

  const emittedSet = new Set(formatted.emittedUids);
  const missingDependencies: string[] = [];
  for (const edge of graph.edges) {
    if (edge.type === "depends-on" && emittedSet.has(edge.from) && !emittedSet.has(edge.to)) {
      missingDependencies.push(`${edge.from}->${edge.to}`);
    }
  }
  if (tc.requireDelivered && missingDependencies.length > 0) {
    failures.push(`missing_delivered_deps:${missingDependencies.join(",")}`);
  }

  const { rr, ndcg } = computeCaseIr(tc, gotUids, gotBareIds);
  const passed = failures.length === 0;
  return {
    id,
    category,
    requires: tc.requires,
    status: passed ? "passed" : "failed",
    passed,
    gotUids,
    emittedUids: formatted.emittedUids,
    deliveredFullUids: formatted.deliveredFullUids,
    deliveredReferenceUids: formatted.deliveredReferenceUids,
    noiseUids,
    unjudgedUids,
    nicheLeakUids,
    missingDependencies,
    estimatedTokens: formatted.emittedUids.length > 0 ? formatted.estimatedTokens : 0,
    reciprocalRank: rr,
    ndcg,
    failures,
    ...(semanticStatus ? { semanticStatus } : {}),
  };
}

function finalizeReport(
  suite: ProbeSuite,
  mode: "lexical" | "semantic",
  caseResults: EvalCaseResult[],
  semanticBreakdown: SemanticBreakdown,
  strategy: "legacy" | "bm25f" | "semantic" = mode === "semantic" ? "semantic" : "legacy",
): EvalReport {
  let candidateHit = 0;
  let expectedHit = 0;
  let expectedTotal = 0;
  let emittedHit = 0;
  let fullHit = 0;
  let refHit = 0;
  let noiseCount = 0;
  let unjudgedCount = 0;
  let totalReturned = 0;
  let selectedHit = 0;
  let selectedJudgedTotal = 0;
  let deliveredHit = 0;
  let deliveredJudgedTotal = 0;
  let tokenTotal = 0;
  let activeCount = 0;
  let nicheLeaks = 0;
  let missingDeps = 0;
  let expDormantCorrect = 0;
  let expDormantTotal = 0;
  let expNonDormantCorrect = 0;
  let expNonDormantTotal = 0;
  let mustAbstainTotal = 0;
  let mustAbstainFalse = 0;
  const rrValues: number[] = [];
  const ndcgValues: number[] = [];
  const byCategory = new Map<string, EvalCaseResult[]>();

  for (let i = 0; i < suite.cases.length; i++) {
    const tc = suite.cases[i]!;
    const cr = caseResults[i]!;
    const catList = byCategory.get(cr.category) ?? [];
    catList.push(cr);
    byCategory.set(cr.category, catList);

    if (cr.status === "not_run") continue;

    const candUids = cr.candidateUids ?? cr.gotUids;
    const candBare = candUids.map((u) => u.split(":").pop() ?? u);
    const bare = cr.gotUids.map((u) => u.split(":").pop() ?? u);
    const emittedBare = cr.emittedUids.map((u) => u.split(":").pop() ?? u);
    const fullBare = cr.deliveredFullUids.map((u) => u.split(":").pop() ?? u);
    const refBare = cr.deliveredReferenceUids.map((u) => u.split(":").pop() ?? u);

    for (const inc of tc.expectInclude) {
      expectedTotal++;
      if (matchesExpectedRef(candUids, candBare, inc)) candidateHit++;
      if (matchesExpectedRef(cr.gotUids, bare, inc)) expectedHit++;
      if (matchesExpectedRef(cr.emittedUids, emittedBare, inc)) emittedHit++;
      if (matchesExpectedRef(cr.deliveredFullUids, fullBare, inc)) fullHit++;
      if (matchesExpectedRef(cr.deliveredReferenceUids, refBare, inc)) refHit++;
    }

    const allowed = new Set([...tc.expectInclude, ...tc.acceptable]);
    const unjudgedSet = new Set(tc.unjudged);
    for (let j = 0; j < cr.gotUids.length; j++) {
      if (refMatchesEntry(cr.gotUids[j]!, bare[j]!, unjudgedSet)) continue;
      selectedJudgedTotal++;
      if (refMatchesEntry(cr.gotUids[j]!, bare[j]!, allowed)) selectedHit++;
    }
    for (let j = 0; j < cr.emittedUids.length; j++) {
      if (refMatchesEntry(cr.emittedUids[j]!, emittedBare[j]!, unjudgedSet)) continue;
      deliveredJudgedTotal++;
      if (refMatchesEntry(cr.emittedUids[j]!, emittedBare[j]!, allowed)) deliveredHit++;
    }

    if (cr.reciprocalRank !== null) rrValues.push(cr.reciprocalRank);
    if (cr.ndcg !== null) ndcgValues.push(cr.ndcg);

    noiseCount += cr.noiseUids.length;
    unjudgedCount += cr.unjudgedUids.length;
    totalReturned += cr.gotUids.length;
    nicheLeaks += cr.nicheLeakUids.length;
    missingDeps += cr.missingDependencies.length;
    if (cr.emittedUids.length > 0) {
      activeCount++;
      tokenTotal += cr.estimatedTokens;
    }

    if (tc.mustAbstain) {
      mustAbstainTotal++;
      if (cr.emittedUids.length > 0) mustAbstainFalse++;
    }

    if (tc.expectDormant !== undefined) {
      const dormantOk = !cr.failures.some((f) => f.startsWith("expected_dormant:"));
      if (tc.expectDormant) {
        expDormantTotal++;
        if (dormantOk) expDormantCorrect++;
      } else {
        expNonDormantTotal++;
        if (dormantOk) expNonDormantCorrect++;
      }
    }
  }

  const totalDorm = expDormantTotal + expNonDormantTotal;
  const correctDorm = expDormantCorrect + expNonDormantCorrect;
  const lexicalCases = caseResults.filter((c) => c.requires === "lexical");
  const semanticCases = caseResults.filter((c) => c.requires === "semantic");
  const perCategory: Record<string, EvalBucketMetrics> = {};
  for (const [cat, items] of byCategory.entries()) {
    perCategory[cat] = toBucket(items);
  }
  const candidateRecallMetric = {
    hit: candidateHit,
    total: expectedTotal,
    rate: expectedTotal > 0 ? round4(candidateHit / expectedTotal) : 1,
  };
  const recallMetric = {
    hit: expectedHit,
    total: expectedTotal,
    rate: expectedTotal > 0 ? round4(expectedHit / expectedTotal) : 1,
  };
  const deliveredMetric = {
    hit: emittedHit,
    total: expectedTotal,
    rate: expectedTotal > 0 ? round4(emittedHit / expectedTotal) : 1,
  };

  return {
    suite: suite.name,
    mode,
    strategy,
    all: toBucket(caseResults),
    lexical: toBucket(lexicalCases),
    semantic: toBucket(semanticCases),
    semanticBreakdown,
    expectedRecall: recallMetric,
    selectedRecall: recallMetric,
    candidateRecallAtK: candidateRecallMetric,
    emittedCoverage: deliveredMetric,
    deliveredCoverage: deliveredMetric,
    fullCoverage: {
      hit: fullHit,
      total: expectedTotal,
      rate: expectedTotal > 0 ? round4(fullHit / expectedTotal) : 1,
    },
    referenceCoverage: {
      hit: refHit,
      total: expectedTotal,
      rate: expectedTotal > 0 ? round4(refHit / expectedTotal) : 1,
    },
    selectedPrecision: {
      hit: selectedHit,
      total: selectedJudgedTotal,
      rate: selectedJudgedTotal > 0 ? round4(selectedHit / selectedJudgedTotal) : null,
    },
    deliveredPrecision: {
      hit: deliveredHit,
      total: deliveredJudgedTotal,
      rate: deliveredJudgedTotal > 0 ? round4(deliveredHit / deliveredJudgedTotal) : null,
    },
    mrr: rrValues.length > 0 ? round4(rrValues.reduce((a, b) => a + b, 0) / rrValues.length) : null,
    ndcg: ndcgValues.length > 0 ? round4(ndcgValues.reduce((a, b) => a + b, 0) / ndcgValues.length) : null,
    mustAbstain: {
      total: mustAbstainTotal,
      falseActivations: mustAbstainFalse,
      rate: mustAbstainTotal > 0 ? round4(mustAbstainFalse / mustAbstainTotal) : null,
    },
    noise: {
      count: noiseCount,
      totalReturned,
      rate: totalReturned > 0 ? round4(noiseCount / totalReturned) : 0,
    },
    unjudgedCount,
    tokenCost: {
      total: tokenTotal,
      avgPerActive: activeCount > 0 ? round4(tokenTotal / activeCount) : 0,
    },
    nicheLeaks,
    missingDependencies: missingDeps,
    dormancyAccuracy: {
      correct: correctDorm,
      total: totalDorm,
      rate: totalDorm > 0 ? round4(correctDorm / totalDorm) : 1,
      expectedDormantCorrect: expDormantCorrect,
      expectedDormantTotal: expDormantTotal,
      expectedNonDormantCorrect: expNonDormantCorrect,
      expectedNonDormantTotal: expNonDormantTotal,
    },
    perCategory,
    cases: caseResults,
  };
}

export function diffEvalReports(baseline: EvalReport, candidate: EvalReport): EvalReportDiff {
  const baseMap = new Map(baseline.cases.map((c) => [c.id, c]));
  const regressedCases: string[] = [];
  const improvedCases: string[] = [];
  for (const cc of candidate.cases) {
    const bc = baseMap.get(cc.id);
    if (!bc || bc.status === "not_run" || cc.status === "not_run") continue;
    if (bc.passed && !cc.passed) regressedCases.push(cc.id);
    if (!bc.passed && cc.passed) improvedCases.push(cc.id);
  }
  const diffOpt = (a: number | null, b: number | null) =>
    a === null || b === null ? null : round4(b - a);
  const baseSel = baseline.selectedRecall ?? baseline.expectedRecall;
  const candSel = candidate.selectedRecall ?? candidate.expectedRecall;
  const strategyMismatch = Boolean(
    baseline.strategy && candidate.strategy && baseline.strategy !== candidate.strategy,
  );
  return {
    suite: candidate.suite,
    ...(strategyMismatch ? { strategyMismatch: true } : {}),
    candidateRecallDelta: round4(candidate.candidateRecallAtK.rate - baseline.candidateRecallAtK.rate),
    selectedRecallDelta: round4(candSel.rate - baseSel.rate),
    deliveredCoverageDelta: round4(candidate.deliveredCoverage.rate - baseline.deliveredCoverage.rate),
    noiseRateDelta: round4(candidate.noise.rate - baseline.noise.rate),
    mrrDelta: diffOpt(baseline.mrr, candidate.mrr),
    ndcgDelta: diffOpt(baseline.ndcg, candidate.ndcg),
    mustAbstainDelta: candidate.mustAbstain.falseActivations - baseline.mustAbstain.falseActivations,
    tokenTotalDelta: candidate.tokenCost.total - baseline.tokenCost.total,
    regressedCases,
    improvedCases,
  };
}

export function evaluateSuite(
  graph: CompiledGraph,
  suite: ProbeSuite,
  baseOptions: Omit<MatchOptions, "excludeDomains"> & { excludeDomains?: string[]; format?: FormatChecklistOptions } = {},
): EvalReport {
  const formatOpts = baseOptions.format ?? { maxItems: baseOptions.maxItems ?? 10, maxTokens: 450 };
  const semanticBreakdown: SemanticBreakdown = {
    invokedPositive: 0,
    invokedNegative: 0,
    skipped: 0,
    unavailable: 0,
    error: 0,
  };
  const caseResults: EvalCaseResult[] = suite.cases.map((tc: ProbeCase) => {
    const id = tc.id ?? tc.name ?? "unnamed";
    const category = tc.category ?? tc.type ?? "general";
    if (tc.requires === "semantic") {
      semanticBreakdown.skipped++;
      return {
        id,
        category,
        requires: tc.requires,
        status: "not_run",
        passed: false,
        gotUids: [],
        emittedUids: [],
        deliveredFullUids: [],
        deliveredReferenceUids: [],
        noiseUids: [],
        unjudgedUids: [],
        nicheLeakUids: [],
        missingDependencies: [],
        estimatedTokens: 0,
        reciprocalRank: null,
        ndcg: null,
        failures: [],
        semanticStatus: "skipped",
      };
    }
    const res = matchQuery(graph, tc.prompt, {
      ...baseOptions,
      excludeDomains: [...(baseOptions.excludeDomains ?? []), ...tc.excludeDomains],
    });
    return scoreCase(graph, tc, res, formatOpts);
  });

  return finalizeReport(suite, "lexical", caseResults, semanticBreakdown);
}

export async function evaluateSuiteSemantic(
  graph: CompiledGraph,
  suite: ProbeSuite,
  config: ResolvedBuzzwordsConfig,
): Promise<EvalReport> {
  const formatOpts: FormatChecklistOptions = {
    maxItems: config.selection.maxChecklistItems,
    maxTokens: config.selection.maxInjectedTokens,
    softOverflowPct: config.selection.softOverflowPct,
    hardMaxTokens: config.selection.hardMaxTokens,
    detailLevel: config.selection.detailLevel,
  };
  const semanticBreakdown: SemanticBreakdown = {
    invokedPositive: 0,
    invokedNegative: 0,
    skipped: 0,
    unavailable: 0,
    error: 0,
  };
  const caseResults: EvalCaseResult[] = [];
  for (const tc of suite.cases) {
    const caseCfg: ResolvedBuzzwordsConfig = {
      ...config,
      selection: {
        ...config.selection,
        excludeDomains: [...config.selection.excludeDomains, ...tc.excludeDomains],
      },
    };
    const { match, trace } = await runSelectionWithTrace(graph, tc.prompt, caseCfg);
    const semStatus = trace.semantic?.status ?? (config.decision.enabled ? "skipped" : "disabled");
    if (tc.requires === "semantic") {
      if (!config.decision.enabled || semStatus === "skipped" || semStatus === "disabled" || semStatus === "no_op") {
        semanticBreakdown.skipped++;
      } else if (semStatus === "unavailable") {
        semanticBreakdown.unavailable++;
      } else if (semStatus === "error") {
        semanticBreakdown.error++;
      } else if (match.matches.length > 0) {
        semanticBreakdown.invokedPositive++;
      } else {
        semanticBreakdown.invokedNegative++;
      }
      if (
        !config.decision.enabled ||
        semStatus === "skipped" ||
        semStatus === "disabled" ||
        semStatus === "no_op" ||
        semStatus === "unavailable" ||
        semStatus === "error"
      ) {
        caseResults.push({
          id: tc.id ?? tc.name ?? "unnamed",
          category: tc.category ?? tc.type ?? "general",
          requires: tc.requires,
          status: "not_run",
          passed: false,
          candidateUids: trace.candidateUids,
          gotUids: match.matches.map((m) => m.node.uid),
          emittedUids: [],
          deliveredFullUids: [],
          deliveredReferenceUids: [],
          noiseUids: [],
          unjudgedUids: [],
          nicheLeakUids: [],
          missingDependencies: [],
          estimatedTokens: 0,
          reciprocalRank: null,
          ndcg: null,
          failures: [],
          semanticStatus: semStatus,
        });
        continue;
      }
    }
    caseResults.push({
      ...scoreCase(graph, tc, match, formatOpts, trace.semantic?.status),
      candidateUids: trace.candidateUids,
    });
  }
  const reportMode: "lexical" | "semantic" = config.decision.enabled ? "semantic" : "lexical";
  const reportStrategy: "legacy" | "bm25f" | "semantic" = config.decision.enabled
    ? "semantic"
    : config.selection.strategy === "legacy"
      ? "legacy"
      : "bm25f";
  return finalizeReport(suite, reportMode, caseResults, semanticBreakdown, reportStrategy);
}
