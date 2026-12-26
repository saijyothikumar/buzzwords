import fs from "node:fs";
import path from "node:path";

export type DevLogLevel = "info" | "warn" | "error";

export interface DevLogEntry {
  ts: string;
  lvl: DevLogLevel;
  src: string;
  op: string;
  code?: string;
  msg: string;
  ctx?: Record<string, unknown>;
}

export interface DevLogOptions {
  logFile?: string;
  maxBytes?: number;
  env?: NodeJS.ProcessEnv;
}

const DEFAULT_MAX_BYTES = 512 * 1024;
const SECRET_KEY_RE = /key|token|secret|auth|password|cookie|bearer|credential/i;
const SECRET_VAL_RE = /(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,}|hf_[A-Za-z0-9]{20,}|(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{12,}|-----BEGIN\s+(?:[A-Z0-9 ]+\s+)?PRIVATE\s+KEY-----|(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^/\s@]*:[^/\s@]+@)/gi;
const MAX_VAL_LEN = 240;
const MAX_DEPTH = 4;

function isDebugEnabled(raw: string | undefined): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false" && v !== "off" && v !== "no";
}

function redactText(text: string): string {
  const cleaned = text.replace(SECRET_VAL_RE, "[redacted]");
  return cleaned.length > MAX_VAL_LEN ? `${cleaned.slice(0, MAX_VAL_LEN)}...` : cleaned;
}

function sanitizeValue(val: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === "number" || typeof val === "boolean") return val;
  if (typeof val === "string") return redactText(val);
  if (typeof val !== "object") return redactText(String(val));
  if (depth >= MAX_DEPTH) return "[max-depth]";
  if (seen.has(val)) return "[circular]";
  seen.add(val);
  if (Array.isArray(val)) return val.slice(0, 12).map((item) => sanitizeValue(item, seen, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    out[k] = SECRET_KEY_RE.test(k) ? "[redacted]" : sanitizeValue(v, seen, depth + 1);
  }
  return out;
}

function sanitizeCtx(ctx?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!ctx || Object.keys(ctx).length === 0) return undefined;
  return sanitizeValue(ctx, new WeakSet<object>(), 0) as Record<string, unknown>;
}

function isSymlink(filePath: string): boolean {
  try {
    return fs.lstatSync(filePath).isSymbolicLink();
  } catch {
    return false;
  }
}

function trimToHalf(filePath: string, maxBytes: number): void {
  const stat = fs.lstatSync(filePath);
  if (stat.isSymbolicLink() || stat.size <= maxBytes) return;
  const target = Math.floor(maxBytes * 0.5);
  const lines = fs.readFileSync(filePath, "utf8").split("\n").filter(Boolean);
  let bytes = 0;
  const kept: string[] = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    let line = lines[i]!;
    let len = Buffer.byteLength(line, "utf8") + 1;
    if (len > maxBytes) {
      // Drop/truncate oversized single line so file always shrinks <= maxBytes
      line = JSON.stringify({ ts: new Date().toISOString(), lvl: "warn", src: "dev-log", op: "trim", msg: "truncated oversized log line" });
      len = Buffer.byteLength(line, "utf8") + 1;
    }
    if (kept.length > 0 && bytes + len > target) break;
    kept.push(line);
    bytes += len;
  }
  kept.reverse();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, kept.length > 0 ? kept.join("\n") + "\n" : "", "utf8");
  fs.renameSync(tmpPath, filePath);
}

/**
 * Minimal single-line JSONL diagnostic logger for dev tracing.
 * Never writes to stdout (preserves hook JSON contracts).
 * Logs info only when BUZZWORDS_DEBUG is truthy (not 0/false/off); always logs warn/error when a log target is set.
 */
export function devLog(
  lvl: DevLogLevel,
  src: string,
  op: string,
  msg: string,
  meta?: { code?: string; ctx?: Record<string, unknown> },
  opts: DevLogOptions = {},
): void {
  try {
    const env = opts.env ?? process.env;
    const rawDebug = env.BUZZWORDS_DEBUG;
    const debugOn = isDebugEnabled(rawDebug);
    if (lvl === "info" && !debugOn) return;

    const entry: DevLogEntry = {
      ts: new Date().toISOString(),
      lvl,
      src,
      op,
      ...(meta?.code ? { code: meta.code } : {}),
      msg: redactText(msg),
      ...(meta?.ctx ? { ctx: sanitizeCtx(meta.ctx) } : {}),
    };

    if (rawDebug === "stderr") {
      const tag = entry.code ? ` [${entry.code}]` : "";
      process.stderr.write(`[bw:${lvl}] ${src}.${op}${tag}: ${entry.msg}\n`);
    }

    const target = opts.logFile ?? env.BUZZWORDS_DEV_LOG;
    if (!target) return;
    if (isSymlink(target)) return;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (isSymlink(path.dirname(target))) return;
    fs.appendFileSync(target, JSON.stringify(entry) + "\n", "utf8");
    trimToHalf(target, opts.maxBytes ?? DEFAULT_MAX_BYTES);
  } catch {
    // Best-effort diagnostics must never crash runtime or hooks
  }
}

export function resolveDefaultDevLogFile(dataDir: string): string {
  return path.join(dataDir, "logs", "dev.jsonl");
}
