export type HostId = "claude-code" | "agent-plugins-1.1";
export type HostHookEvent = "SessionStart" | "UserPromptSubmit" | "Stop";

export type HostHookResult =
  | { kind: "none" }
  | { kind: "context"; text: string }
  | { kind: "continue"; reason: string }
  | { kind: "deny"; reason: string };

export interface ParsedHostInput {
  event: HostHookEvent;
  sessionId: string;
  cwd: string;
  hasExplicitCwd: boolean;
  prompt: string;
  continuationActive: boolean;
}

export function isHostId(value: unknown): value is HostId {
  return value === "claude-code" || value === "agent-plugins-1.1";
}

export function isHookEvent(value: unknown): value is HostHookEvent {
  return value === "SessionStart" || value === "UserPromptSubmit" || value === "Stop";
}

export function parseHookInput(event: HostHookEvent, raw: unknown): ParsedHostInput {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const sessionId = typeof obj.session_id === "string" && obj.session_id.trim() ? obj.session_id : "unknown";
  const hasExplicitCwd = typeof obj.cwd === "string" && obj.cwd.trim().length > 0;
  const cwd = hasExplicitCwd ? (obj.cwd as string) : process.cwd();
  const prompt = typeof obj.prompt === "string" ? obj.prompt : "";
  const continuationActive = obj.continuation_active === true || obj.stop_hook_active === true;

  return {
    event,
    sessionId,
    cwd,
    hasExplicitCwd,
    prompt,
    continuationActive,
  };
}

export function hostDataDir(host: HostId, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const key = host === "claude-code" ? "CLAUDE_PLUGIN_DATA" : "PLUGIN_DATA";
  const val = env[key]?.trim();
  return val ? val : undefined;
}

export function encodeHookResult(host: HostId, event: HostHookEvent, result: HostHookResult): string {
  if (result.kind === "none") return "";

  if (result.kind === "context") {
    const text = result.text.trim();
    if (!text) return "";
    if (event !== "SessionStart" && event !== "UserPromptSubmit") return "";
    if (host === "claude-code") {
      return JSON.stringify({
        hookSpecificOutput: { hookEventName: event, additionalContext: text },
      });
    }
    return JSON.stringify({ additional_context: text });
  }

  if (result.kind === "continue") {
    const reason = result.reason.trim();
    if (!reason || event !== "Stop") return "";
    if (host === "claude-code") {
      return JSON.stringify({
        hookSpecificOutput: { hookEventName: "Stop", additionalContext: reason },
      });
    }
    return JSON.stringify({ decision: "continue", reason });
  }

  if (result.kind === "deny") {
    const reason = result.reason.trim();
    if (!reason || event !== "UserPromptSubmit") return "";
    if (host === "claude-code") {
      return JSON.stringify({ decision: "block", reason });
    }
    return JSON.stringify({ decision: "deny", reason });
  }

  return "";
}
