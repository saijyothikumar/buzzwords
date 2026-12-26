import { resolveCliDataDir } from "../config/runtime-paths.js";

export type HostId = "claude-code" | "agent-plugins-1.1" | "antigravity";
export type HostHookEvent = "SessionStart" | "UserPromptSubmit" | "PreInvocation" | "Stop";

export type HostHookResult =
  | { kind: "none" }
  | { kind: "context"; text: string }
  | { kind: "continue"; reason: string }
  | { kind: "deny"; reason: string };

export interface ParsedHostInput {
  event: HostHookEvent;
  sessionId: string;
  hasSessionId: boolean;
  cwd: string;
  hasExplicitCwd: boolean;
  workspaceRoot?: string;
  prompt: string;
  invocationNum?: number;
  continuationActive: boolean;
}

export function isHostId(value: unknown): value is HostId {
  return value === "claude-code" || value === "agent-plugins-1.1" || value === "antigravity";
}

export function isHookEvent(value: unknown): value is HostHookEvent {
  return value === "SessionStart" || value === "UserPromptSubmit" || value === "PreInvocation" || value === "Stop";
}

export function parseHookInput(
  event: HostHookEvent,
  raw: unknown,
  host?: HostId,
): ParsedHostInput {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const isAgy = host === "antigravity" || event === "PreInvocation";

  if (isAgy) {
    const wsPaths = Array.isArray(obj.workspacePaths)
      ? obj.workspacePaths.filter((p): p is string => typeof p === "string" && p.trim().length > 0)
      : [];
    const workspaceRoot = wsPaths[0];
    const hasExplicitCwd = typeof obj.cwd === "string" && obj.cwd.trim().length > 0;
    const cwd = hasExplicitCwd ? (obj.cwd as string) : workspaceRoot ?? process.cwd();
    const hasSessionId = typeof obj.conversationId === "string" && obj.conversationId.trim().length > 0;
    const sessionId = hasSessionId ? (obj.conversationId as string).trim() : "unknown";
    const prompt = typeof obj.lastUserInput === "string" ? obj.lastUserInput : "";
    const invocationNum = typeof obj.invocationNum === "number" ? obj.invocationNum : undefined;
    const continuationActive = obj.continuationActive === true;
    return {
      event,
      sessionId,
      hasSessionId,
      cwd,
      hasExplicitCwd: hasExplicitCwd || Boolean(workspaceRoot),
      workspaceRoot,
      prompt,
      invocationNum,
      continuationActive,
    };
  }

  const hasSessionId = typeof obj.session_id === "string" && obj.session_id.trim().length > 0;
  const sessionId = hasSessionId ? (obj.session_id as string).trim() : "unknown";
  const hasExplicitCwd = typeof obj.cwd === "string" && obj.cwd.trim().length > 0;
  const cwd = hasExplicitCwd ? (obj.cwd as string) : process.cwd();
  const prompt = typeof obj.prompt === "string" ? obj.prompt : "";
  const continuationActive = obj.continuation_active === true || obj.stop_hook_active === true;

  return {
    event,
    sessionId,
    hasSessionId,
    cwd,
    hasExplicitCwd,
    prompt,
    continuationActive,
  };
}

export function hostDataDir(host: HostId, env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (host === "antigravity") {
    const val = env.PLUGIN_DATA?.trim();
    return val ? val : resolveCliDataDir(env);
  }
  const key = host === "claude-code" ? "CLAUDE_PLUGIN_DATA" : "PLUGIN_DATA";
  const val = env[key]?.trim();
  return val ? val : undefined;
}

export function encodeHookResult(host: HostId, event: HostHookEvent, result: HostHookResult): string {
  if (result.kind === "none") return "";

  if (result.kind === "context") {
    const text = result.text.trim();
    if (!text) return "";
    if (host === "antigravity") {
      if (event === "SessionStart") {
        return JSON.stringify({
          injectSteps: [{ systemMessage: { systemMessage: text } }],
        });
      }
      if (event === "PreInvocation") {
        return JSON.stringify({
          injectSteps: [{ systemMessage: { systemMessage: text } }],
          terminationBehavior: "",
        });
      }
      return "";
    }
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
    if (host === "antigravity") {
      return JSON.stringify({ decision: "continue", reason });
    }
    if (host === "claude-code") {
      return JSON.stringify({
        hookSpecificOutput: { hookEventName: "Stop", additionalContext: reason },
      });
    }
    return JSON.stringify({ decision: "continue", reason });
  }

  if (result.kind === "deny") {
    const reason = result.reason.trim();
    if (!reason) return "";
    if (host === "antigravity" && event === "PreInvocation") {
      return JSON.stringify({
        injectSteps: [{ errorMessage: { userMessage: reason } }],
        terminationBehavior: "terminate",
      });
    }
    if (event !== "UserPromptSubmit") return "";
    if (host === "claude-code") {
      return JSON.stringify({ decision: "block", reason });
    }
    return JSON.stringify({ decision: "deny", reason });
  }

  return "";
}
