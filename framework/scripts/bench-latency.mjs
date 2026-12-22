import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { compileGraph } from "../dist/graph/compiler.js";
import { handleHookEvent } from "../dist/hooks/handlers.js";
import { BuzzwordsConfigSchema } from "../dist/schemas/config.js";

const TOTAL_ENTRIES = 2000;
const DOMAINS = ["backend", "frontend", "security", "data"];
const ITERATIONS = 15;

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-bench-"));
try {
  const sourcesDir = path.join(tmp, "sources");
  const indexDir = path.join(tmp, "index");
  const stateDir = path.join(tmp, "state");
  for (const d of DOMAINS) fs.mkdirSync(path.join(sourcesDir, d), { recursive: true });

  for (let i = 0; i < TOTAL_ENTRIES; i++) {
    const dom = DOMAINS[i % DOMAINS.length];
    const id = `${dom.slice(0, 2).toUpperCase()}-${String(i).padStart(4, "0")}`;
    fs.writeFileSync(
      path.join(sourcesDir, dom, `rule-${i}.md`),
      [
        "---",
        `id: ${id}`,
        `name: synthetic-rule-${i}`,
        `domain: ${dom}`,
        "type: entry",
        "kind: rule",
        "priority: situational",
        "status: active",
        `summary: Synthetic benchmark rule ${i} covering timeout retry cache validation.`,
        "---",
        `Body for rule ${i}.`,
      ].join("\n"),
      "utf8",
    );
  }

  const parsed = BuzzwordsConfigSchema.parse({
    configVersion: 1,
    telemetry: { enabled: false },
    decision: { enabled: false },
  });
  const cfg = {
    ...parsed,
    configPath: path.join(tmp, "buzzwords.config.yaml"),
    baseDir: tmp,
    resolvedPaths: {
      sourcesDir,
      indexDir,
      stateDir,
      parkingDir: path.join(stateDir, "parking"),
      telemetryFile: path.join(stateDir, "telemetry.jsonl"),
      activeChecklistFile: path.join(stateDir, "active-checklist.json"),
    },
  };

  const tCompile = performance.now();
  compileGraph({ sourcesDir, indexDir });
  const coldCompileMs = Number((performance.now() - tCompile).toFixed(2));

  const samples = [];
  for (let i = 0; i < ITERATIONS; i++) {
    const t0 = performance.now();
    await handleHookEvent(
      {
        event: "UserPromptSubmit",
        sessionId: "bench",
        cwd: tmp,
        prompt: `check BE-0004 retry timeout cache validation iteration ${i}`,
        raw: {},
      },
      cfg,
    );
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  console.log(
    JSON.stringify(
      {
        entries: TOTAL_ENTRIES,
        iterations: ITERATIONS,
        coldCompileMs,
        p50Ms: percentile(samples, 50),
        p95Ms: percentile(samples, 95),
        maxMs: percentile(samples, 100),
      },
      null,
      2,
    ),
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
