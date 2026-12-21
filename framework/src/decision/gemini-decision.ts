import type { DomainMeta, GraphNode } from "../schemas/graph.js";
import type { HarvestCandidate } from "../schemas/hooks.js";

export interface DecisionSettings {
  enabled: boolean;
  model: string;
  apiBaseUrl: string;
  apiKeyEnvVar: string;
  confidenceThreshold: number;
  timeoutMs: number;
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

/**
 * Optional System 1 client for Google's Decisions API (`gemini-decision-2`).
 * Uses native Node `fetch` + `AbortSignal.timeout`; fails open (returns `null`)
 * when disabled, unconfigured, timed out, or unreachable so hooks never break.
 */
export async function callGeminiDecisions(
  settings: DecisionSettings,
  input: string,
  questions: Record<string, DecisionQuestion>,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DecisionResponse | null> {
  if (!settings.enabled || Object.keys(questions).length === 0) return null;
  const apiKey = env[settings.apiKeyEnvVar]?.trim();
  if (!apiKey) return null;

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
      signal: AbortSignal.timeout(settings.timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<DecisionResponse>;
    if (!data || typeof data !== "object" || !data.answers || typeof data.answers !== "object") {
      return null;
    }
    return data as DecisionResponse;
  } catch {
    return null;
  }
}

export function readNoulScore(
  resp: DecisionResponse,
  key: string,
): { probability: number; confidence: number } | null {
  const ans = resp.answers[key] as Partial<NoulAnswer> | undefined;
  if (!ans || ans.type !== "noul" || typeof ans.noul !== "number") return null;
  const confidence = typeof ans.confidence === "number" ? ans.confidence : ans.noul;
  return { probability: ans.noul, confidence };
}

/**
 * Parallel `noul` relevance checks across domains for vague/semantic prompts.
 * Returns matched domain IDs above `confidenceThreshold`, or `null` on fallback.
 */
export async function routeDomainsWithDecision(
  settings: DecisionSettings,
  prompt: string,
  domains: DomainMeta[],
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string[] | null> {
  if (!settings.enabled || !settings.useFor.routing || domains.length === 0) return null;
  const questions: Record<string, DecisionQuestion> = {};
  for (const dom of domains.slice(0, 100)) {
    questions[dom.id] = {
      type: "noul",
      instructions: `Does this user request involve "${dom.title}" (${dom.description || dom.triggers.join(", ")})?`,
    };
  }
  const resp = await callGeminiDecisions(settings, prompt, questions, fetchImpl, env);
  if (!resp) return null;

  return domains
    .filter((dom) => {
      const score = readNoulScore(resp, dom.id);
      return score !== null && score.probability >= settings.confidenceThreshold;
    })
    .map((dom) => dom.id);
}

/**
 * Re-ranks deterministic top-K candidate nodes using a single parallel call.
 * Returns UID -> probability map, or `null` on fallback.
 */
export async function rerankCandidatesWithDecision(
  settings: DecisionSettings,
  prompt: string,
  candidates: GraphNode[],
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Map<string, number> | null> {
  if (!settings.enabled || !settings.useFor.reranking || candidates.length === 0) {
    return null;
  }
  const subset = candidates.slice(0, 50);
  const questions: Record<string, DecisionQuestion> = {};
  subset.forEach((node, idx) => {
    questions[`c_${idx}`] = {
      type: "noul",
      instructions: `Is this checklist rule directly relevant to the user request? Rule: "${node.name} — ${node.summary}"`,
    };
  });
  const resp = await callGeminiDecisions(settings, prompt, questions, fetchImpl, env);
  if (!resp) return null;

  const scores = new Map<string, number>();
  subset.forEach((node, idx) => {
    const score = readNoulScore(resp, `c_${idx}`);
    if (score !== null) scores.set(node.uid, score.probability);
  });
  return scores;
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
