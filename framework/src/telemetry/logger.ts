import fs from "node:fs";
import path from "node:path";

export interface TelemetryEvent {
  ts: string;
  event: "match" | "hook" | "harvest";
  sessionId?: string;
  queryPreview?: string;
  dormant?: boolean;
  matchedUids?: string[];
  coveredDomains?: string[];
  missingCategories?: string[];
  hookEvent?: string;
  adapter?: string;
}

export function recordTelemetry(
  telemetryFile: string,
  enabled: boolean,
  entry: Omit<TelemetryEvent, "ts">,
): void {
  if (!enabled) return;
  try {
    fs.mkdirSync(path.dirname(telemetryFile), { recursive: true });
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n";
    fs.appendFileSync(telemetryFile, line, "utf8");
  } catch {
    // Telemetry is best-effort and must never break hooks
  }
}

export function readTelemetrySummary(telemetryFile: string): {
  totalEvents: number;
  dormantCount: number;
  topMissingTerms: Array<{ term: string; count: number }>;
  topMatchedUids: Array<{ uid: string; count: number }>;
} {
  if (!fs.existsSync(telemetryFile)) {
    return { totalEvents: 0, dormantCount: 0, topMissingTerms: [], topMatchedUids: [] };
  }
  const lines = fs.readFileSync(telemetryFile, "utf8").split("\n").filter(Boolean);
  let dormantCount = 0;
  const missing = new Map<string, number>();
  const matched = new Map<string, number>();

  for (const line of lines) {
    try {
      const ev = JSON.parse(line) as TelemetryEvent;
      if (ev.dormant) dormantCount++;
      for (const term of ev.missingCategories ?? []) {
        missing.set(term, (missing.get(term) ?? 0) + 1);
      }
      for (const uid of ev.matchedUids ?? []) {
        matched.set(uid, (matched.get(uid) ?? 0) + 1);
      }
    } catch {
      // Ignore corrupt lines
    }
  }

  const sortDesc = (m: Map<string, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  return {
    totalEvents: lines.length,
    dormantCount,
    topMissingTerms: sortDesc(missing).map(([term, count]) => ({ term, count })),
    topMatchedUids: sortDesc(matched).map(([uid, count]) => ({ uid, count })),
  };
}
