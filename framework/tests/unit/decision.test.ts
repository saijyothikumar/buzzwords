import { describe, expect, it, vi } from "vitest";
import {
  callGeminiDecisions,
  checkGeneralizabilityWithDecision,
  rerankCandidatesWithDecision,
  routeDomainsWithDecision,
  type DecisionSettings,
} from "../../src/decision/gemini-decision.js";

const BASE_SETTINGS: DecisionSettings = {
  enabled: true,
  model: "gemini-decision-2",
  apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
  apiKeyEnvVar: "GEMINI_API_KEY",
  confidenceThreshold: 0.7,
  timeoutMs: 500,
  useFor: {
    routing: true,
    reranking: true,
    generalizability: true,
  },
};

describe("optional gemini-decision-2 client", () => {
  it("returns null without calling fetch when disabled or API key missing", async () => {
    const fetchSpy = vi.fn();
    expect(
      await callGeminiDecisions(
        { ...BASE_SETTINGS, enabled: false },
        "hello",
        { q: { type: "noul", instructions: "test?" } },
        fetchSpy as unknown as typeof fetch,
        { GEMINI_API_KEY: "test-key" },
      ),
    ).toBeNull();
    expect(
      await callGeminiDecisions(
        BASE_SETTINGS,
        "hello",
        { q: { type: "noul", instructions: "test?" } },
        fetchSpy as unknown as typeof fetch,
        {},
      ),
    ).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends expected REST payload and filters domains by confidenceThreshold", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        answers: {
          motion: { type: "noul", noul: 0.92, confidence: 0.95 },
          backend: { type: "noul", noul: 0.18, confidence: 0.88 },
        },
        usage: { total_input_tokens: 42, total_output_tokens: 0 },
      }),
    });

    const routed = await routeDomainsWithDecision(
      BASE_SETTINGS,
      "make the checkout button feel snappy and reassuring",
      [
        {
          id: "motion",
          title: "Motion",
          description: "UI motion",
          triggers: ["animation"],
          negativeTriggers: [],
          facets: {},
          priorityScale: ["always", "situational", "niche"],
          fallbackScale: null,
          sourcePath: "motion/domain.yaml",
        },
        {
          id: "backend",
          title: "Backend",
          description: "APIs and caching",
          triggers: ["api"],
          negativeTriggers: [],
          facets: {},
          priorityScale: ["always", "situational", "niche"],
          fallbackScale: null,
          sourcePath: "backend/domain.yaml",
        },
      ],
      fetchMock as unknown as typeof fetch,
      { GEMINI_API_KEY: "dummy-key" },
    );

    expect(routed).toEqual(["motion"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/decisions");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("dummy-key");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("gemini-decision-2");
    expect(body.questions.motion.type).toBe("noul");
  });

  it("fails open (returns null) on HTTP error or network timeout", async () => {
    const failFetch = vi.fn().mockRejectedValue(new Error("timeout"));
    const reranked = await rerankCandidatesWithDecision(
      BASE_SETTINGS,
      "query",
      [
        {
          uid: "d:1",
          slug: "one",
          name: "One",
          domain: "d",
          type: "entry",
          kind: "rule",
          priority: "always",
          status: "active",
          summary: "rule one",
          aliases: [],
          tags: [],
          signals: [],
          facets: {},
          minimums: [],
          related: [],
          conflicts: [],
          sameAs: [],
          distinctFrom: [],
          supersedes: [],
          dependsOn: [],
          filePath: "d/1.md",
          lineStart: 1,
          parser: "frontmatter-node",
          extras: {},
        },
      ],
      failFetch as unknown as typeof fetch,
      { GEMINI_API_KEY: "dummy-key" },
    );
    expect(reranked).toBeNull();
  });

  it("evaluates generalizability via noul check", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        answers: {
          reusable: { type: "noul", noul: 0.42, confidence: 0.8 },
        },
      }),
    });
    const res = await checkGeneralizabilityWithDecision(
      BASE_SETTINGS,
      {
        name: "rename-widget-tab",
        slug: "rename-widget-tab",
        domain: "ui",
        kind: "rule",
        priority: "situational",
        applicability: "optional",
        summary: "Rename tab 3 to Reports in the Acme sidebar.",
        rationale: "Requested by Acme PM.",
        aliases: [],
        tags: [],
        generalizable: true,
      },
      fetchMock as unknown as typeof fetch,
      { GEMINI_API_KEY: "dummy-key" },
    );
    expect(res?.reusable).toBe(false);
    expect(res?.probability).toBe(0.42);
  });
});
