import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  detectHarness,
  formatHookOutput,
  normalizeHookInput,
} from "../../src/adapters/harness.js";
import {
  checkGeneralizability,
  stageHarvestCandidate,
} from "../../src/harvester/harvester.js";
import { estimateTokens, formatMicroChecklist } from "../../src/checklist/formatter.js";

describe("harness adapters", () => {
  it("detects Claude Code via env and emits camelCase hookSpecificOutput", () => {
    const adapter = detectHarness("auto", { CLAUDE_PLUGIN_ROOT: "/tmp/p" });
    expect(adapter).toBe("claude-code");
    const wire = formatHookOutput(adapter, "UserPromptSubmit", {
      additionalContext: "hello",
    });
    expect(wire).toEqual({
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: "hello",
      },
    });
  });

  it("defaults to Agent Plugins 1.1 flat additional_context", () => {
    const adapter = detectHarness("auto", {});
    expect(adapter).toBe("agent-plugins-1.1");
    const wire = formatHookOutput(adapter, "UserPromptSubmit", {
      additionalContext: "hello",
    });
    expect(wire).toEqual({ additional_context: "hello" });
  });

  it("normalizes snake_case and camelCase hook inputs", () => {
    const input = normalizeHookInput("UserPromptSubmit", {
      session_id: "s-1",
      user_prompt: "build cache",
    });
    expect(input.sessionId).toBe("s-1");
    expect(input.prompt).toBe("build cache");
  });
});

describe("harvester generalizability filter & staging", () => {
  it("rejects machine-specific paths and potential secrets", () => {
    const res = checkGeneralizability({
      name: "bad",
      slug: "bad",
      domain: "backend",
      kind: "rule",
      priority: "situational",
      applicability: "recommended",
      summary: "Edit C:\\Users\\alice\\repo\\secret.env with key sk-1234567890abcdef12345",
      rationale: "Fixed my local setup.",
      aliases: [],
      tags: [],
      generalizable: true,
    });
    expect(res.passed).toBe(false);
    expect(res.reasons.length).toBeGreaterThanOrEqual(2);
  });

  it("stages reusable candidate as parked YAML with mandatory approval message", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-harvest-"));
    try {
      const staged = stageHarvestCandidate(
        {
          name: "bound-external-timeouts",
          slug: "bound-external-timeouts",
          domain: "reliability",
          kind: "rule",
          priority: "always",
          applicability: "mandatory",
          summary: "Set explicit connect and read timeouts on every outbound HTTP call.",
          rationale: "Prevents hung workers across all backend services.",
          aliases: ["http timeout"],
          tags: ["reliability"],
          generalizable: true,
        },
        {
          parkingDir: tmp,
          approvalMode: "mandatory",
          autoTriggerReviewerAgent: true,
          generalizabilityCheck: true,
        },
      );
      expect(staged.accepted).toBe(true);
      expect(staged.stagedPath && fs.existsSync(staged.stagedPath)).toBe(true);
      expect(staged.nextAction).toContain("MANDATORY");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("checklist token budget", () => {
  it("respects maxTokens ceiling when many matches exist", () => {
    const fakeNode = (i: number) => ({
      uid: `d:N-${i}`,
      id: `N-${i}`,
      slug: `n-${i}`,
      name: `Pattern ${i}`,
      domain: "d",
      type: "entry" as const,
      kind: "pattern" as const,
      priority: "always" as const,
      status: "active" as const,
      summary: "A concise high-signal engineering buzzword rule repeated for budget testing.",
      aliases: [],
      tags: [],
      facets: {},
      minimums: [],
      related: [],
      conflicts: [],
      sameAs: [],
      distinctFrom: [],
      supersedes: [],
      dependsOn: [],
      filePath: "d/a.md",
      lineStart: 1,
      parser: "family-table" as const,
      extras: {},
    });

    const out = formatMicroChecklist(
      {
        query: "test",
        tokens: ["test"],
        dormant: false,
        matches: Array.from({ length: 15 }, (_, i) => ({
          node: fakeNode(i),
          score: 5,
          reasons: ["token:test"],
        })),
        coveredDomains: ["d"],
        missingCategories: [],
        excluded: [],
        requiredMinimums: [],
      },
      { maxItems: 15, maxTokens: 120 },
    );
    const checkedCount = (out.match(/^- \[ \] /gm) ?? []).length;
    expect(checkedCount).toBeGreaterThan(0);
    expect(checkedCount).toBeLessThan(15);
    expect(estimateTokens(out)).toBeLessThanOrEqual(160);
  });
});
