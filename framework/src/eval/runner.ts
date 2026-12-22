import { matchQuery, type MatchOptions } from "../matcher/matcher.js";
import type { CompiledGraph } from "../schemas/graph.js";
import type { ProbeCase, ProbeSuite } from "../schemas/hooks.js";

export interface EvalCaseResult {
  id: string;
  category: string;
  requires: "lexical" | "semantic";
  passed: boolean;
  gotUids: string[];
  noiseUids: string[];
  nicheLeakUids: string[];
  failures: string[];
}

export interface EvalBucketMetrics {
  total: number;
  passed: number;
  passRate: number;
}

export interface EvalReport {
  suite: string;
  all: EvalBucketMetrics;
  lexical: EvalBucketMetrics;
  semantic: EvalBucketMetrics;
  expectedRecall: { hit: number; total: number; rate: number };
  noise: { count: number; totalReturned: number; rate: number };
  nicheLeaks: number;
  dormancyAccuracy: { correct: number; total: number; rate: number };
  cases: EvalCaseResult[];
}

function matchesExpectedRef(gotUids: string[], gotBareIds: string[], ref: string): boolean {
  return ref.includes(":") ? gotUids.includes(ref) : gotBareIds.includes(ref);
}

function toBucket(items: EvalCaseResult[]): EvalBucketMetrics {
  const passed = items.filter((c) => c.passed).length;
  return {
    total: items.length,
    passed,
    passRate: items.length > 0 ? Number((passed / items.length).toFixed(4)) : 1,
  };
}

export function evaluateSuite(
  graph: CompiledGraph,
  suite: ProbeSuite,
  baseOptions: Omit<MatchOptions, "excludeDomains"> & { excludeDomains?: string[] } = {},
): EvalReport {
  let expectedHit = 0;
  let expectedTotal = 0;
  let noiseCount = 0;
  let totalReturned = 0;
  let nicheLeaks = 0;
  let dormantCorrect = 0;
  let dormantTotal = 0;

  const caseResults: EvalCaseResult[] = suite.cases.map((tc: ProbeCase) => {
    const id = tc.id ?? tc.name ?? "unnamed";
    const category = tc.category ?? tc.type ?? "general";
    const res = matchQuery(graph, tc.prompt, {
      ...baseOptions,
      excludeDomains: [...(baseOptions.excludeDomains ?? []), ...tc.excludeDomains],
    });
    const gotUids = res.matches.map((m) => m.node.uid);
    const gotBareIds = res.matches.map((m) => m.node.id ?? m.node.slug);
    const failures: string[] = [];

    for (const inc of tc.expectInclude) {
      expectedTotal++;
      if (matchesExpectedRef(gotUids, gotBareIds, inc)) expectedHit++;
      else failures.push(`missing:${inc}`);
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
    if (tc.expectDormant !== undefined) {
      if (tc.expectDormant) {
        dormantTotal++;
        if (res.dormant) dormantCorrect++;
      }
      if (res.dormant !== tc.expectDormant) {
        failures.push(`expected_dormant:${tc.expectDormant}`);
      }
    }

    const allowed = new Set([...tc.expectInclude, ...tc.acceptable]);
    const noiseUids = res.matches
      .filter((m) => {
        const bare = m.node.id ?? m.node.slug;
        return !allowed.has(m.node.uid) && !allowed.has(bare);
      })
      .map((m) => m.node.uid);
    noiseCount += noiseUids.length;
    totalReturned += gotUids.length;

    const nicheLeakUids = res.matches
      .filter((m) => {
        if (m.node.priority !== "niche") return false;
        const bare = m.node.id ?? m.node.slug;
        return !tc.expectInclude.includes(m.node.uid) && !tc.expectInclude.includes(bare);
      })
      .map((m) => m.node.uid);
    nicheLeaks += nicheLeakUids.length;

    return {
      id,
      category,
      requires: tc.requires,
      passed: failures.length === 0,
      gotUids,
      noiseUids,
      nicheLeakUids,
      failures,
    };
  });

  const lexicalCases = caseResults.filter((c) => c.requires === "lexical");
  const semanticCases = caseResults.filter((c) => c.requires === "semantic");

  return {
    suite: suite.name,
    all: toBucket(caseResults),
    lexical: toBucket(lexicalCases),
    semantic: toBucket(semanticCases),
    expectedRecall: {
      hit: expectedHit,
      total: expectedTotal,
      rate: expectedTotal > 0 ? Number((expectedHit / expectedTotal).toFixed(4)) : 1,
    },
    noise: {
      count: noiseCount,
      totalReturned,
      rate: totalReturned > 0 ? Number((noiseCount / totalReturned).toFixed(4)) : 0,
    },
    nicheLeaks,
    dormancyAccuracy: {
      correct: dormantCorrect,
      total: dormantTotal,
      rate: dormantTotal > 0 ? Number((dormantCorrect / dormantTotal).toFixed(4)) : 1,
    },
    cases: caseResults,
  };
}
