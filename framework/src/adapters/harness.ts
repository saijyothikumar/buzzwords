import type { HarnessAdapterName, HookEventName } from "../schemas/config.js";
import type {
  NormalizedHookInput,
  NormalizedHookOutput,
} from "../schemas/hooks.js";

export type ConcreteAdapter = Exclude<HarnessAdapterName, "auto">;

export function detectHarness(
  configured: HarnessAdapterName,
  env: NodeJS.ProcessEnv = process.env,
  rawPayload: Record<string, unknown> = {},
): ConcreteAdapter {
  if (configured !== "auto") return configured;
  if (env.CLAUDE_PLUGIN_ROOT || env.CLAUDE_PROJECT_DIR || env.CLAUDECODE) {
    return "claude-code";
  }
  if (env.CURSOR_PLUGIN_ROOT || env.CURSOR_TRACE_ID) {
    return "cursor";
  }
  if (env.ANTIGRAVITY_PLUGIN_ROOT || env.AGY_SESSION_ID) {
    return "antigravity";
  }
  if (typeof rawPayload.hook_event_name === "string") {
    return "claude-code";
  }
  return "agent-plugins-1.1";
}

export function normalizeHookInput(
  event: HookEventName,
  rawPayload: Record<string, unknown>,
): NormalizedHookInput {
  const sessionId = String(
    rawPayload.session_id ?? rawPayload.sessionId ?? "default",
  );
  const cwd = String(rawPayload.cwd ?? process.cwd());
  const prompt =
    typeof rawPayload.prompt === "string"
      ? rawPayload.prompt
      : typeof rawPayload.user_prompt === "string"
        ? rawPayload.user_prompt
        : undefined;
  const toolName =
    typeof rawPayload.tool_name === "string"
      ? rawPayload.tool_name
      : typeof rawPayload.toolName === "string"
        ? rawPayload.toolName
        : undefined;
  const rawToolInput = rawPayload.tool_input ?? rawPayload.toolInput;
  const toolInput =
    rawToolInput && typeof rawToolInput === "object" && !Array.isArray(rawToolInput)
      ? (rawToolInput as Record<string, unknown>)
      : undefined;
  const transcriptPath =
    typeof rawPayload.transcript_path === "string"
      ? rawPayload.transcript_path
      : typeof rawPayload.transcriptPath === "string"
        ? rawPayload.transcriptPath
        : undefined;

  return {
    event,
    sessionId,
    cwd,
    prompt,
    toolName,
    toolInput,
    toolOutput: rawPayload.tool_output ?? rawPayload.toolOutput,
    transcriptPath,
    raw: rawPayload,
  };
}

/**
 * Formats normalized hook output into the target harness wire JSON.
 * Upgrading Agent Plugins 1.1 -> 1.2/2.0 only requires changing this adapter.
 */
export function formatHookOutput(
  adapter: ConcreteAdapter,
  event: HookEventName,
  output: NormalizedHookOutput,
): Record<string, unknown> {
  if (adapter === "claude-code") {
    const out: Record<string, unknown> = {};
    const specific: Record<string, unknown> = { hookEventName: event };
    if (output.additionalContext) {
      specific.additionalContext = output.additionalContext;
    }
    if (event === "PreToolUse" && (output.decision === "deny" || output.decision === "block")) {
      specific.permissionDecision = "deny";
      if (output.reason) specific.permissionDecisionReason = output.reason;
    }
    if (event === "Stop" && output.decision === "block") {
      out.decision = "block";
      if (output.reason) out.reason = output.reason;
    }
    if (Object.keys(specific).length > 1) {
      out.hookSpecificOutput = specific;
    }
    if (output.systemMessage) out.systemMessage = output.systemMessage;
    return out;
  }

  // Agent Plugins 1.1 / Cursor / Antigravity / generic flat contract
  const out: Record<string, unknown> = {};
  if (output.additionalContext) out.additional_context = output.additionalContext;
  if (output.decision) out.decision = output.decision;
  if (output.reason) out.reason = output.reason;
  if (output.systemMessage) out.system_message = output.systemMessage;
  return out;
}
