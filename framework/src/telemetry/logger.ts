import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type TraceOutcome =
  | "selected"
  | "dormant_empty_kb"
  | "dormant_excluded_domains"
  | "dormant_weak_evidence"
  | "dormant_budget_cap"
  | "provider_unavailable"
  | "degraded_provider_fallback";

export type TraceStrategy = "deterministic" | "hybrid-route" | "hybrid-rerank";

export type FeedbackVerdict =
  | "useful"
  | "irrelevant"
  | "missing_detail"
  | "contradictory"
  | "applied";

export type RankingTuple = [uid: string, rank: number, score: number, reasonCode: string];

export interface SemanticTraceMeta {
  status: "skipped" | "invoked" | "unavailable" | "error" | "no_op";
  reason?: string;
  model?: string;
  durationMs?: number;
  inputTokens?: number;
  candidateCount?: number;
  eligibleCount?: number;
  evaluatedCount?: number;
  changedTopSet?: boolean;
  changedMembership?: boolean;
  changedOrder?: boolean;
}

export interface TelemetryEvent {
  ts: string;
  traceId?: string;
  event: "match" | "hook" | "harvest" | "feedback";
  sessionId?: string;
  engineVersion?: string;
  graphRevision?: string;
  strategy?: TraceStrategy;
  outcome?: TraceOutcome;
  durationMs?: number;
  eligibleDomains?: string[];
  dormant?: boolean;
  retrievedCount?: number;
  emittedUids?: string[];
  omittedCount?: number;
  estimatedTokens?: number;
  coveredDomains?: string[];
  missingTermCount?: number;
  rankings?: RankingTuple[];
  semantic?: SemanticTraceMeta;
  hookEvent?: string;
  adapter?: string;
  uid?: string;
  verdict?: FeedbackVerdict;
}

export interface RecordTelemetryOptions {
  maxBytes?: number;
}

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_REASON_TAGS = new Set([
  "exact-uid",
  "exact-id",
  "exact-name",
  "alias",
  "signal",
  "facet",
  "token",
  "domain-trigger",
  "family-minimum",
  "gemini-decision-2",
  "semantic-route",
  "semantic-rerank",
  "semantic-reject",
  "proximity",
  "term",
  "activate",
]);

export function createTraceId(): string {
  return crypto.randomBytes(6).toString("hex");
}

export function hashSessionId(rawSessionId: string): string {
  const digest = crypto.createHash("sha256").update(rawSessionId || "default").digest("hex");
  return `s_${digest.slice(0, 10)}`;
}

export function sanitizeReasonCode(rawReason: string | undefined): string {
  if (!rawReason) return "other";
  const prefix = rawReason.split(":")[0] ?? "";
  return ALLOWED_REASON_TAGS.has(prefix) ? prefix : "other";
}

function trimLogToLimit(filePath: string, maxBytes: number): void {
  const stat = fs.statSync(filePath);
  if (stat.size <= maxBytes) return;
  const targetBytes = Math.max(0, Math.floor(maxBytes * 0.5));
  const lines = fs.readFileSync(filePath, "utf8").split("\n").filter(Boolean);
  let keptBytes = 0;
  const kept: string[] = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    const bytes = Buffer.byteLength(line, "utf8") + 1;
    if (kept.length > 0 && keptBytes + bytes > targetBytes) break;
    kept.push(line);
    keptBytes += bytes;
  }
  kept.reverse();
  fs.writeFileSync(filePath, kept.length > 0 ? kept.join("\n") + "\n" : "", "utf8");
}

export function recordTelemetry(
  telemetryFile: string,
  enabled: boolean,
  entry: Omit<TelemetryEvent, "ts">,
  options: RecordTelemetryOptions = {},
): void {
  if (!enabled) return;
  try {
    fs.mkdirSync(path.dirname(telemetryFile), { recursive: true });
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n";
    fs.appendFileSync(telemetryFile, line, "utf8");
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    if (maxBytes > 0) trimLogToLimit(telemetryFile, maxBytes);
  } catch {
    // Best-effort telemetry
  }
}

export function recordFeedback(
  telemetryFile: string,
  enabled: boolean,
  feedback: { traceId: string; uid: string; verdict: FeedbackVerdict },
  options: RecordTelemetryOptions = {},
): void {
  recordTelemetry(
    telemetryFile,
    enabled,
    {
      event: "feedback",
      traceId: feedback.traceId,
      uid: feedback.uid,
      verdict: feedback.verdict,
    },
    options,
  );
}

function readAllEvents(telemetryFile: string): TelemetryEvent[] {
  if (!fs.existsSync(telemetryFile)) return [];
  const lines = fs.readFileSync(telemetryFile, "utf8").split("\n").filter(Boolean);
  const events: TelemetryEvent[] = [];
  for (const line of lines) {
    try {
      events.push(JSON.parse(line) as TelemetryEvent);
    } catch {
      // Skip corrupt lines
    }
  }
  return events;
}

export function readRecentTraces(telemetryFile: string, limit = 20): TelemetryEvent[] {
  const events = readAllEvents(telemetryFile);
  return events.slice(-Math.max(1, limit)).reverse();
}

export function findTraceById(telemetryFile: string, traceId: string): TelemetryEvent | null {
  const events = readAllEvents(telemetryFile);
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i]!;
    if (ev.traceId === traceId && ev.event === "match") return ev;
  }
  return null;
}

export function readTelemetrySummary(telemetryFile: string): {
  totalEvents: number;
  dormantCount: number;
  avgDurationMs: number;
  topMatchedUids: Array<{ uid: string; count: number }>;
  outcomeCounts: Record<string, number>;
  feedbackCounts: Record<string, number>;
  semanticInvocations: number;
  semanticChangedTopSet: number;
} {
  const events = readAllEvents(telemetryFile);
  let dormantCount = 0;
  let durationSum = 0;
  let durationCount = 0;
  let semanticInvocations = 0;
  let semanticChangedTopSet = 0;
  const matched = new Map<string, number>();
  const outcomeCounts: Record<string, number> = {};
  const feedbackCounts: Record<string, number> = {};

  for (const ev of events) {
    if (ev.dormant) dormantCount++;
    if (typeof ev.durationMs === "number") {
      durationSum += ev.durationMs;
      durationCount++;
    }
    if (ev.outcome) {
      outcomeCounts[ev.outcome] = (outcomeCounts[ev.outcome] ?? 0) + 1;
    }
    if (ev.event === "feedback" && ev.verdict) {
      feedbackCounts[ev.verdict] = (feedbackCounts[ev.verdict] ?? 0) + 1;
    }
    if (ev.semantic?.status === "invoked") {
      semanticInvocations++;
      if (ev.semantic.changedTopSet) semanticChangedTopSet++;
    }
    for (const uid of ev.emittedUids ?? []) {
      matched.set(uid, (matched.get(uid) ?? 0) + 1);
    }
  }

  const topMatchedUids = [...matched.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([uid, count]) => ({ uid, count }));

  return {
    totalEvents: events.length,
    dormantCount,
    avgDurationMs: durationCount > 0 ? Number((durationSum / durationCount).toFixed(2)) : 0,
    topMatchedUids,
    outcomeCounts,
    feedbackCounts,
    semanticInvocations,
    semanticChangedTopSet,
  };
}
