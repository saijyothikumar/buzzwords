import type { DomainMeta, GraphNode } from "../schemas/graph.js";
import type { HarvestCandidate } from "../schemas/hooks.js";
import { devLog } from "../telemetry/dev-log.js";

export interface DecisionSettings {
  enabled: boolean;
  model: string;
  apiBaseUrl: string;
  apiKeyEnvVar: string;
  confidenceThreshold: number;
  timeoutMs: number;
  maxRouteCandidates?: number;
  rerankPoolSize?: number;
  useFor: {
    routing: boolean;
    reranking: boolean;
    generalizability: boolean;
  };
}

export type DecisionQuestion =
  | { type: "noul"; instructions: string }
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  | { type: "score"; instructions: string; levels: Record<string, string> };

export interface NoulAnswer {
  type: "noul";
  noul: number;
  confidence: number;
}

export interface DecisionResponse {
  answers: Record<string, NoulAnswer | Record<string, unknown>>;
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
  };
}

const TRUSTED_DECISION_HOSTS = new Set(["generativelanguage.googleapis.com"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isTrustedApiBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (LOOPBACK_HOSTS.has(host)) {
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    }
    return parsed.protocol === "https:" && TRUSTED_DECISION_HOSTS.has(host);
  } catch {
    return false;
  }
}

export interface DecisionCallMeta {
  status: "invoked" | "unavailable" | "error" | "skipped";
  reason?: string;
  durationMs: number;
  inputTokens?: number;
  eligibleCount?: number;
  evaluatedCount?: number;
}

export interface DecisionCallResult {
  response: DecisionResponse | null;
  meta: DecisionCallMeta;
}

export async function callGeminiDecisionsDetailed(
  settings: DecisionSettings,
  input: string,
  questions: Record<string, DecisionQuestion>,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ response: DecisionResponse | null; status: DecisionCallMeta["status"]; reason?: string; durationMs: number; inputTokens?: number }> {
  const start = performance.now();
  if (!settings.enabled || Object.keys(questions).length === 0) {
    return { response: null, status: "skipped", reason: "disabled_or_empty", durationMs: 0 };
  }
  if (!isTrustedApiBaseUrl(settings.apiBaseUrl)) {
    return { response: null, status: "unavailable", reason: "untrusted_endpoint", durationMs: 0 };
  }
  const apiKey = env[settings.apiKeyEnvVar]?.trim();
  if (!apiKey) {
    return { response: null, status: "unavailable", reason: "missing_api_key", durationMs: 0 };
  }

  const base = settings.apiBaseUrl.replace(/\/+$/, "");
  const url = `${base}/decisions`;

  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model: settings.model,
        input,
        questions,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(settings.timeoutMs),
    });
    const durationMs = Math.round(performance.now() - start);
    if (!res.ok) {
      devLog("warn", "decision.gemini", "call", `Provider HTTP error`, { code: `HTTP_${res.status}`, ctx: { durationMs, model: settings.model } });
      return { response: null, status: "error", reason: `http_${res.status}`, durationMs };
    }
    const data = (await res.json()) as Partial<DecisionResponse>;
    if (!data || typeof data !== "object" || !data.answers || typeof data.answers !== "object") {
      return { response: null, status: "error", reason: "malformed_response", durationMs };
    }
    return {
      response: data as DecisionResponse,
      status: "invoked",
      durationMs,
      inputTokens: data.usage?.total_input_tokens,
    };
  } catch (err) {
    const durationMs = Math.round(performance.now() - start);
    const name = err instanceof Error ? err.name : "";
    return {
      response: null,
      status: "error",
      reason: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network_error",
      durationMs,
    };
  }
}

export async function callGeminiDecisions(
  settings: DecisionSettings,
  input: string,
  questions: Record<string, DecisionQuestion>,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DecisionResponse | null> {
  const res = await callGeminiDecisionsDetailed(settings, input, questions, fetchImpl, env);
  return res.response;
}

function isProbability(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

export function readNoulScore(
  resp: DecisionResponse,
  key: string,
): { probability: number; confidence: number } | null {
  if (!Object.hasOwn(resp.answers, key)) return null;
  const ans = resp.answers[key] as Partial<NoulAnswer> | undefined;
  if (!ans || ans.type !== "noul" || !isProbability(ans.noul)) return null;
  const confidence = isProbability(ans.confidence)
    ? ans.confidence
    : Math.max(ans.noul, 1 - ans.noul);
  return { probability: ans.noul, confidence };
}

export async function routeDomainsWithDecisionDetailed(
  settings: DecisionSettings,
  prompt: string,
  domains: DomainMeta[],
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ domains: string[] | null; meta: DecisionCallMeta }> {
  if (!settings.enabled || !settings.useFor.routing || domains.length === 0) {
    return { domains: null, meta: { status: "skipped", reason: "disabled_or_no_domains", durationMs: 0 } };
  }
  const questions: Record<string, DecisionQuestion> = {};
  for (const dom of domains.slice(0, 100)) {
    questions[dom.id] = {
      type: "noul",
      instructions: `Does this user request involve "${dom.title}" (${dom.description || dom.triggers.join(", ")})?`,
    };
  }
  const call = await callGeminiDecisionsDetailed(settings, prompt, questions, fetchImpl, env);
  if (!call.response) {
    return {
      domains: null,
      meta: { status: call.status, reason: call.reason, durationMs: call.durationMs },
    };
  }

  const matched = domains
    .filter((dom) => {
      const score = readNoulScore(call.response!, dom.id);
      return score !== null && score.probability >= settings.confidenceThreshold;
    })
    .map((dom) => dom.id);
  return {
    domains: matched,
    meta: { status: "invoked", durationMs: call.durationMs, inputTokens: call.inputTokens },
  };
}

export async function routeDomainsWithDecision(
  settings: DecisionSettings,
  prompt: string,
  domains: DomainMeta[],
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string[] | null> {
  const res = await routeDomainsWithDecisionDetailed(settings, prompt, domains, fetchImpl, env);
  return res.domains;
}

/**
 * Rank entries for semantic routing shortlist instead of arbitrary graph-order slice(0, limit).
 * Uses lightweight domain/summary/alias overlap + priority tie-breaking so large corpora get fair coverage.
 */
export function selectSemanticShortlist(
  entries: GraphNode[],
  prompt: string,
  limit: number,
): GraphNode[] {
  if (entries.length <= limit) return entries;
  const qWords = new Set(
    prompt
      .toLowerCase()
      .split(/[^a-z0-9_-]+/)
      .filter((w) => w.length >= 3),
  );
  const scored = entries.map((node) => {
    const hay = [
      node.id ?? "",
      node.name,
      node.domain,
      node.summary,
      ...node.aliases,
      ...(node.signals ?? []),
    ]
      .join(" ")
      .toLowerCase();
    let overlap = 0;
    for (const w of qWords) {
      if (hay.includes(w)) overlap++;
    }
    const prioBoost = node.priority === "always" ? 0.5 : node.priority === "situational" ? 0.2 : 0;
    return { node, score: overlap + prioBoost };
  });
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.node.uid.localeCompare(b.node.uid);
  });
  return scored.slice(0, limit).map((s) => s.node);
}

export async function scoreEntriesWithDecisionDetailed(
  settings: DecisionSettings,
  prompt: string,
  entries: GraphNode[],
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
  options: { maxCandidates?: number } = {},
): Promise<{ scores: Map<string, number> | null; meta: DecisionCallMeta }> {
  const eligibleCount = entries.length;
  if (!settings.enabled || !settings.useFor.routing || entries.length === 0) {
    return { scores: null, meta: { status: "skipped", reason: "disabled_or_no_entries", durationMs: 0, eligibleCount, evaluatedCount: 0 } };
  }
  const limit = Math.max(1, options.maxCandidates ?? settings.maxRouteCandidates ?? 60);
  const subset = selectSemanticShortlist(entries, prompt, limit);
  const evaluatedCount = subset.length;
  const questions: Record<string, DecisionQuestion> = {};
  subset.forEach((node, idx) => {
    questions[`e_${idx}`] = {
      type: "noul",
      instructions: `Does the engineering rule "${node.name}" (${node.summary}) directly apply to this user request?`,
    };
  });
  const call = await callGeminiDecisionsDetailed(settings, prompt, questions, fetchImpl, env);
  if (!call.response) {
    return {
      scores: null,
      meta: { status: call.status, reason: call.reason, durationMs: call.durationMs, eligibleCount, evaluatedCount },
    };
  }

  const scores = new Map<string, number>();
  subset.forEach((node, idx) => {
    const score = readNoulScore(call.response!, `e_${idx}`);
    if (score !== null && score.probability >= settings.confidenceThreshold) {
      scores.set(node.uid, score.probability);
    }
  });
  return {
    scores,
    meta: { status: "invoked", durationMs: call.durationMs, inputTokens: call.inputTokens, eligibleCount, evaluatedCount },
  };
}

export async function rerankCandidatesWithDecisionDetailed(
  settings: DecisionSettings,
  prompt: string,
  candidates: GraphNode[],
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
  options: { maxCandidates?: number } = {},
): Promise<{ scores: Map<string, number> | null; meta: DecisionCallMeta }> {
  const eligibleCount = candidates.length;
  if (!settings.enabled || !settings.useFor.reranking || candidates.length === 0) {
    return { scores: null, meta: { status: "skipped", reason: "disabled_or_no_candidates", durationMs: 0, eligibleCount, evaluatedCount: 0 } };
  }
  const limit = Math.max(1, options.maxCandidates ?? settings.rerankPoolSize ?? 50);
  const subset = candidates.slice(0, limit);
  const evaluatedCount = subset.length;
  const questions: Record<string, DecisionQuestion> = {};
  subset.forEach((node, idx) => {
    questions[`c_${idx}`] = {
      type: "noul",
      instructions: `Is this checklist rule directly relevant to the user request? Rule: "${node.name} — ${node.summary}"`,
    };
  });
  const call = await callGeminiDecisionsDetailed(settings, prompt, questions, fetchImpl, env);
  if (!call.response) {
    return {
      scores: null,
      meta: { status: call.status, reason: call.reason, durationMs: call.durationMs, eligibleCount, evaluatedCount },
    };
  }

  const scores = new Map<string, number>();
  subset.forEach((node, idx) => {
    const score = readNoulScore(call.response!, `c_${idx}`);
    if (score !== null) scores.set(node.uid, score.probability);
  });
  return {
    scores,
    meta: { status: "invoked", durationMs: call.durationMs, inputTokens: call.inputTokens, eligibleCount, evaluatedCount },
  };
}

export async function rerankCandidatesWithDecision(
  settings: DecisionSettings,
  prompt: string,
  candidates: GraphNode[],
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Map<string, number> | null> {
  const res = await rerankCandidatesWithDecisionDetailed(settings, prompt, candidates, fetchImpl, env);
  return res.scores;
}

/**
 * Semantic generalizability check for harvested candidates.
 * Callers MUST run the deterministic secret/path leak regex BEFORE calling this.
 */
export async function checkGeneralizabilityWithDecision(
  settings: DecisionSettings,
  candidate: HarvestCandidate,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ reusable: boolean; probability: number; confidence: number } | null> {
  if (!settings.enabled || !settings.useFor.generalizability) return null;
  const text = `Rule: ${candidate.name}\nSummary: ${candidate.summary}\nRationale: ${candidate.rationale}`;
  const resp = await callGeminiDecisions(
    settings,
    text,
    {
      reusable: {
        type: "noul",
        instructions:
          "Is this engineering rule reusable across unrelated projects rather than tied to one specific repository or one-off task?",
      },
    },
    fetchImpl,
    env,
  );
  if (!resp) return null;
  const score = readNoulScore(resp, "reusable");
  if (!score) return null;
  return {
    reusable: score.probability >= settings.confidenceThreshold,
    probability: score.probability,
    confidence: score.confidence,
  };
}
