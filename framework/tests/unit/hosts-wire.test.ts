import { describe, expect, it } from "vitest";
import { encodeHookResult, hostDataDir, parseHookInput } from "../../src/hosts/wire.js";

describe("hosts wire layer", () => {
  it.each(["claude-code", "agent-plugins-1.1"] as const)(
    "encodes none and blank context as empty string for %s on all events",
    (host) => {
      for (const ev of ["SessionStart", "UserPromptSubmit", "Stop"] as const) {
        expect(encodeHookResult(host, ev, { kind: "none" })).toBe("");
        expect(encodeHookResult(host, ev, { kind: "context", text: "   \n " })).toBe("");
      }
    },
  );

  it("encodes Agent Plugins 1.1 outputs and drops unsupported combinations", () => {
    expect(JSON.parse(encodeHookResult("agent-plugins-1.1", "SessionStart", { kind: "context", text: "hi" }))).toEqual({
      additional_context: "hi",
    });
    expect(JSON.parse(encodeHookResult("agent-plugins-1.1", "UserPromptSubmit", { kind: "context", text: "ok" }))).toEqual({
      additional_context: "ok",
    });
    expect(JSON.parse(encodeHookResult("agent-plugins-1.1", "Stop", { kind: "continue", reason: "harvest" }))).toEqual({
      decision: "continue",
      reason: "harvest",
    });
    expect(JSON.parse(encodeHookResult("agent-plugins-1.1", "UserPromptSubmit", { kind: "deny", reason: "nope" }))).toEqual({
      decision: "deny",
      reason: "nope",
    });
    expect(encodeHookResult("agent-plugins-1.1", "SessionStart", { kind: "deny", reason: "nope" })).toBe("");
    expect(encodeHookResult("agent-plugins-1.1", "Stop", { kind: "context", text: "hi" })).toBe("");
  });

  it("encodes Claude Code outputs accurately", () => {
    for (const ev of ["SessionStart", "UserPromptSubmit"] as const) {
      expect(JSON.parse(encodeHookResult("claude-code", ev, { kind: "context", text: "ctx" }))).toEqual({
        hookSpecificOutput: { hookEventName: ev, additionalContext: "ctx" },
      });
    }
    expect(JSON.parse(encodeHookResult("claude-code", "Stop", { kind: "continue", reason: "go" }))).toEqual({
      hookSpecificOutput: { hookEventName: "Stop", additionalContext: "go" },
    });
    expect(JSON.parse(encodeHookResult("claude-code", "UserPromptSubmit", { kind: "deny", reason: "stop" }))).toEqual({
      decision: "block",
      reason: "stop",
    });
  });

  it("parses loop flags strictly and handles malformed inputs safely", () => {
    expect(parseHookInput("Stop", { continuation_active: true }).continuationActive).toBe(true);
    expect(parseHookInput("Stop", { stop_hook_active: true }).continuationActive).toBe(true);
    expect(parseHookInput("Stop", { continuation_active: "true" }).continuationActive).toBe(false);
    expect(parseHookInput("Stop", { stop_hook_active: "true" }).continuationActive).toBe(false);

    for (const bad of [null, 42, "str", ["arr"]]) {
      expect(parseHookInput("UserPromptSubmit", bad).prompt).toBe("");
    }
  });

  it("reads only each host's own data directory variable", () => {
    expect(hostDataDir("claude-code", { PLUGIN_DATA: "/ap" })).toBeUndefined();
    expect(hostDataDir("agent-plugins-1.1", { CLAUDE_PLUGIN_DATA: "/cc" })).toBeUndefined();
    expect(hostDataDir("claude-code", { CLAUDE_PLUGIN_DATA: "/cc" })).toBe("/cc");
    expect(hostDataDir("agent-plugins-1.1", { PLUGIN_DATA: "/ap" })).toBe("/ap");
  });
});
