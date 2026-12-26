import fs from "node:fs";
import path from "node:path";
import { withRuntimePaths } from "../config/runtime-paths.js";
import { handleHookEvent } from "../hooks/handlers.js";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import { hashSessionId } from "../telemetry/logger.js";
import {
  encodeHookResult,
  hostDataDir,
  parseHookInput,
  type HostHookEvent,
  type HostHookResult,
  type HostId,
} from "./wire.js";

const MARKER_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function claimOncePerSession(stateDir: string, name: string, sessionId: string): boolean {
  const dir = path.join(stateDir, "once", name);
  fs.mkdirSync(dir, { recursive: true });
  const markerPath = path.join(dir, hashSessionId(sessionId));
  try {
    fs.writeFileSync(markerPath, new Date().toISOString() + "\n", { encoding: "utf8", flag: "wx" });
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  }
}

export function pruneOldOnceMarkers(stateDir: string, maxAgeMs = MARKER_MAX_AGE_MS): void {
  const onceRoot = path.join(stateDir, "once");
  if (!fs.existsSync(onceRoot)) return;
  const cutoff = Date.now() - maxAgeMs;
  for (const bucket of fs.readdirSync(onceRoot, { withFileTypes: true })) {
    if (!bucket.isDirectory()) continue;
    const bucketDir = path.join(onceRoot, bucket.name);
    for (const file of fs.readdirSync(bucketDir, { withFileTypes: true })) {
      if (!file.isFile()) continue;
      const abs = path.join(bucketDir, file.name);
      try {
        if (fs.statSync(abs).mtimeMs < cutoff) fs.unlinkSync(abs);
      } catch {
        // Best-effort pruning
      }
    }
  }
}

export function readStdin(maxMs = 1000): Promise<string> {
  if (process.stdin.isTTY) return Promise.resolve("");
  return new Promise((resolve) => {
    let settled = false;
    const chunks: Buffer[] = [];
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.stdin.removeAllListeners("data");
      process.stdin.removeAllListeners("end");
      process.stdin.removeAllListeners("error");
      process.stdin.pause();
      resolve(Buffer.concat(chunks).toString("utf8"));
    };
    const timer = setTimeout(finish, maxMs);
    process.stdin.on("data", (c) => chunks.push(Buffer.from(c)));
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
  });
}

export async function runHook(
  host: HostId,
  event: HostHookEvent,
  stdinText: string,
  config: ResolvedBuzzwordsConfig,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  try {
    let raw: unknown = {};
    if (stdinText.trim()) {
      raw = JSON.parse(stdinText);
    }
    const parsed = parseHookInput(event, raw, host);
    if (event === "Stop" && parsed.continuationActive) {
      return "";
    }
    if (event === "PreInvocation" && parsed.invocationNum !== undefined && parsed.invocationNum !== 0) {
      return "";
    }

    const runtimeCfg = withRuntimePaths(config, {
      dataDir: hostDataDir(host, env),
      projectDir: parsed.hasExplicitCwd ? parsed.cwd : undefined,
      workspaceRoot: parsed.workspaceRoot,
    });

    if (event === "SessionStart") {
      try {
        pruneOldOnceMarkers(runtimeCfg.resolvedPaths.stateDir);
      } catch {
        // Non-fatal marker cleanup
      }
    }

    const handlerEvent = event === "PreInvocation" ? "UserPromptSubmit" : event;
    const out = await handleHookEvent(
      {
        event: handlerEvent,
        sessionId: parsed.sessionId,
        cwd: parsed.cwd,
        prompt: parsed.prompt,
        raw: {},
      },
      runtimeCfg,
    );
    const text = out.additionalContext?.trim() ?? "";
    if (!text) return "";

    let result: HostHookResult;
    if (event === "Stop") {
      if (!parsed.hasSessionId) {
        return "";
      }
      if (!claimOncePerSession(runtimeCfg.resolvedPaths.stateDir, "harvest", parsed.sessionId)) {
        return "";
      }
      result = { kind: "continue", reason: text };
    } else {
      result = { kind: "context", text };
    }

    return encodeHookResult(host, event, result);
  } catch {
    return "";
  }
}
