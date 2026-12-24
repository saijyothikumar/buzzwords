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
  gotUids: string[];
  emittedUids: string[];
  noiseUids: string[];
  nicheLeakUids: string[];
  missingDependencies: string[];
  failures: string[];
  semanticStatus?: string;
}

export interface EvalBucketMetrics {
  total: number;
  passed: number;
  notRun: number;
  passRate: number;
}

export interface EvalReport {
  suite: string;
  mode: "lexical" | "semantic";
  all: EvalBucketMetrics;
  lexical: EvalBucketMetrics;
  semantic: EvalBucketMetrics;
  expectedRecall: { hit: number; total: number; rate: number };
  emittedCoverage: { hit: number; total: number; rate: number };
  noise: { count: number; totalReturned: number; rate: number };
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
  cases: EvalCaseResult[];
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
    passRate: executed.length > 0 ? Number((passed / executed.length).toFixed(4)) : 1,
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
  const failures: string[] = [];

  for (const inc of tc.expectInclude) {
    if (!matchesExpectedRef(gotUids, gotBareIds, inc)) failures.push(`missing:${inc}`);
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

  const allowed = new Set([...tc.expectInclude, ...tc.acceptable]);
  const noiseUids = res.matches
    .filter((m) => {
      const bare = m.node.id ?? m.node.slug;
      return !allowed.has(m.node.uid) && !allowed.has(bare);
    })
    .map((m) => m.node.uid);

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

  const passed = failures.length === 0;
  return {
    id,
    category,
    requires: tc.requires,
    status: passed ? "passed" : "failed",
    passed,
    gotUids,
    emittedUids: formatted.emittedUids,
    noiseUids,
    nicheLeakUids,
    missingDependencies,
    failures,
    ...(semanticStatus ? { semanticStatus } : {}),
  };
}

function finalizeReport(
  suite: ProbeSuite,
  mode: "lexical" | "semantic",
  caseResults: EvalCaseResult[],
): EvalReport {
  let expectedHit = 0;
  let expectedTotal = 0;
  let emittedHit = 0;
  let noiseCount = 0;
  let totalReturned = 0;
  let nicheLeaks = 0;
  let missingDeps = 0;
  let expDormantCorrect = 0;
  let expDormantTotal = 0;
  let expNonDormantCorrect = 0;
  let expNonDormantTotal = 0;

  for (let i = 0; i < suite.cases.length; i++) {
    const tc = suite.cases[i]!;
    const cr = caseResults[i]!;
    if (cr.status === "not_run") continue;

    for (const inc of tc.expectInclude) {
      expectedTotal++;
      const bare = cr.gotUids.map((u) => u.split(":").pop() ?? u);
      const emittedBare = cr.emittedUids.map((u) => u.split(":").pop() ?? u);
      if (matchesExpectedRef(cr.gotUids, bare, inc)) expectedHit++;
      if (matchesExpectedRef(cr.emittedUids, emittedBare, inc)) emittedHit++;
    }
    noiseCount += cr.noiseUids.length;
    totalReturned += cr.gotUids.length;
    nicheLeaks += cr.nicheLeakUids.length;
    missingDeps += cr.missingDependencies.length;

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

  return {
    suite: suite.name,
    mode,
    all: toBucket(caseResults),
    lexical: toBucket(lexicalCases),
    semantic: toBucket(semanticCases),
    expectedRecall: {
      hit: expectedHit,
      total: expectedTotal,
      rate: expectedTotal > 0 ? Number((expectedHit / expectedTotal).toFixed(4)) : 1,
    },
    emittedCoverage: {
      hit: emittedHit,
      total: expectedTotal,
      rate: expectedTotal > 0 ? Number((emittedHit / expectedTotal).toFixed(4)) : 1,
    },
    noise: {
      count: noiseCount,
      totalReturned,
      rate: totalReturned > 0 ? Number((noiseCount / totalReturned).toFixed(4)) : 0,
    },
    nicheLeaks,
    missingDependencies: missingDeps,
    dormancyAccuracy: {
      correct: correctDorm,
      total: totalDorm,
      rate: totalDorm > 0 ? Number((correctDorm / totalDorm).toFixed(4)) : 1,
      expectedDormantCorrect: expDormantCorrect,
      expectedDormantTotal: expDormantTotal,
      expectedNonDormantCorrect: expNonDormantCorrect,
      expectedNonDormantTotal: expNonDormantTotal,
    },
    cases: caseResults,
  };
}

export function evaluateSuite(
  graph: CompiledGraph,
  suite: ProbeSuite,
  baseOptions: Omit<MatchOptions, "excludeDomains"> & { excludeDomains?: string[]; format?: FormatChecklistOptions } = {},
): EvalReport {
  const formatOpts = baseOptions.format ?? { maxItems: baseOptions.maxItems ?? 10, maxTokens: 450 };
  const caseResults: EvalCaseResult[] = suite.cases.map((tc: ProbeCase) => {
    const id = tc.id ?? tc.name ?? "unnamed";
    const category = tc.category ?? tc.type ?? "general";
    if (tc.requires === "semantic") {
      return {
        id,
        category,
        requires: tc.requires,
        status: "not_run",
        passed: false,
        gotUids: [],
        emittedUids: [],
        noiseUids: [],
        nicheLeakUids: [],
        missingDependencies: [],
        failures: [],
      };
    }
    const res = matchQuery(graph, tc.prompt, {
      ...baseOptions,
      excludeDomains: [...(baseOptions.excludeDomains ?? []), ...tc.excludeDomains],
    });
    return scoreCase(graph, tc, res, formatOpts);
  });

  return finalizeReport(suite, "lexical", caseResults);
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
    if (tc.requires === "semantic" && (!config.decision.enabled || trace.semantic?.status === "unavailable")) {
      caseResults.push({
        id: tc.id ?? tc.name ?? "unnamed",
        category: tc.category ?? tc.type ?? "general",
        requires: tc.requires,
        status: "not_run",
        passed: false,
        gotUids: match.matches.map((m) => m.node.uid),
        emittedUids: [],
        noiseUids: [],
        nicheLeakUids: [],
        missingDependencies: [],
        failures: [],
        semanticStatus: trace.semantic?.status ?? "disabled",
      });
      continue;
    }
    caseResults.push(scoreCase(graph, tc, match, formatOpts, trace.semantic?.status));
  }
  return finalizeReport(suite, "semantic", caseResults);
}
