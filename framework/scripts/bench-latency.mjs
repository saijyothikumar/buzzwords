import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { stringify as stringifyYaml } from "yaml";
import { compileGraph } from "../dist/graph/compiler.js";
import { handleHookEvent } from "../dist/hooks/handlers.js";
import { BuzzwordsConfigSchema } from "../dist/schemas/config.js";

const frameworkDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binPath = path.resolve(frameworkDir, "../plugin/bin/buzzwords.mjs");

const DOMAINS = ["backend", "frontend", "security", "data", "reporting"];
const rawIters = parseArg("--iters=");
const WARM_ITERS = rawIters === null ? 100 : Number(rawIters);
if (!Number.isInteger(WARM_ITERS) || WARM_ITERS <= 0) {
  console.error(`[-] Invalid --iters value: "${rawIters}" (must be a positive integer)`);
  process.exit(1);
}
const WARMUP_ITERS = 5;

function parseArg(prefix) {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function dirSizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    total += ent.isDirectory() ? dirSizeBytes(p) : fs.statSync(p).size;
  }
  return total;
}

function generateSyntheticCorpus(sourcesDir, count) {
  for (const d of DOMAINS) fs.mkdirSync(path.join(sourcesDir, d), { recursive: true });
  for (let i = 0; i < count; i++) {
    const dom = DOMAINS[i % DOMAINS.length];
    const id = `${dom.slice(0, 2).toUpperCase()}-${String(i).padStart(4, "0")}`;
    // Deterministic shared common terms + unique identifiers to stress DF/ranking
    const bucket = i % 10;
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
        `summary: Synthetic rule ${i} covering timeout retry cache validation bucket-${bucket} service query.`,
        "---",
        `Body for rule ${i}. Includes shared term collision token alpha-${bucket}.`,
      ].join("\n"),
      "utf8",
    );
  }
}

function makeCfg(baseDir, sourcesDir, indexDir, stateDir) {
  const parsed = BuzzwordsConfigSchema.parse({
    configVersion: 1,
    telemetry: { enabled: false },
    decision: { enabled: false },
  });
  return {
    ...parsed,
    configPath: path.join(baseDir, "buzzwords.config.yaml"),
    baseDir,
    resolvedPaths: {
      sourcesDir,
      indexDir,
      stateDir,
      parkingDir: path.join(stateDir, "parking"),
      telemetryFile: path.join(stateDir, "telemetry.jsonl"),
    },
  };
}

async function benchSize(size) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `bw-bench-${size}-`));
  try {
    const sourcesDir =
      size === 24
        ? path.join(frameworkDir, "tests/fixtures/eval/seed-corpus")
        : path.join(tmp, "sources");
    const indexDir = path.join(tmp, "index");
    const stateDir = path.join(tmp, "state");
    if (size !== 24) generateSyntheticCorpus(sourcesDir, size);

    const tCompile = performance.now();
    compileGraph({ sourcesDir, indexDir });
    const coldCompileMs = Number((performance.now() - tCompile).toFixed(2));
    const indexBytes = dirSizeBytes(indexDir);

    const cfg = makeCfg(tmp, sourcesDir, indexDir, stateDir);
    const tmpCfgPath = path.join(tmp, "buzzwords.config.yaml");
    fs.writeFileSync(
      tmpCfgPath,
      stringifyYaml({
        configVersion: 1,
        paths: { sourcesDir, projectSourcesDir: "", indexDir, stateDir },
        telemetry: { enabled: false },
        decision: { enabled: false },
      }),
      "utf8",
    );

    const activePrompt =
      size === 24
        ? "Connection pool exhausted and random tenant sees wrong timezone"
        : "check BA-0005 retry timeout cache validation bucket-5";
    const noMatchPrompt = "Suggest a vegetarian pasta recipe with garlic and spinach";
    const longMixedPrompt =
      "Refactor README intro paragraph, then inspect slow report query with duplicate rows on pagination, " +
      "check retry backoff and auth fail-closed behavior, adjust footer shade slightly, verify timezone bucket-3, " +
      "and avoid unrelated mobile layout changes across legacy documentation files. ".repeat(3);

    // Warm-up
    for (let i = 0; i < WARMUP_ITERS; i++) {
      await handleHookEvent({ event: "UserPromptSubmit", sessionId: "warmup", cwd: tmp, prompt: activePrompt, raw: {} }, cfg);
    }

    // Track true peak RSS across the run
    let peakRssBytes = process.memoryUsage().rss;
    const sampleRss = () => {
      const r = process.memoryUsage().rss;
      if (r > peakRssBytes) peakRssBytes = r;
    };

    const measure = async (prompt) => {
      const samples = [];
      let deadlineFailures = 0;
      for (let i = 0; i < WARM_ITERS; i++) {
        const t0 = performance.now();
        await handleHookEvent({ event: "UserPromptSubmit", sessionId: "bench", cwd: tmp, prompt, raw: {} }, cfg);
        const dt = performance.now() - t0;
        if (dt > cfg.hooks.timeoutMs) deadlineFailures++;
        samples.push(dt);
        if (i % 10 === 0) sampleRss();
      }
      sampleRss();
      samples.sort((a, b) => a - b);
      return {
        p50Ms: percentile(samples, 50),
        p95Ms: percentile(samples, 95),
        p99Ms: percentile(samples, 99),
        maxMs: percentile(samples, 100),
        deadlineFailures,
      };
    };

    const warmActive = await measure(activePrompt);
    const warmNoMatch = await measure(noMatchPrompt);
    const warmLongMixed = await measure(longMixedPrompt);

    // Real multi-process concurrent burst (4 simultaneous child processes with clean teardown on error)
    const activeChildren = [];
    const runChild = (prompt) =>
      new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [binPath, "match", "--config", tmpCfgPath, prompt], {
          cwd: frameworkDir,
          stdio: "ignore",
          env: { ...process.env, BUZZWORDS_DATA: "" },
        });
        activeChildren.push(child);
        const timer = setTimeout(() => {
          child.kill();
          reject(new Error("concurrent child timed out"));
        }, 15000);
        child.on("exit", (code) => {
          clearTimeout(timer);
          if (code === 0) resolve();
          else reject(new Error(`concurrent child exited with code ${code}`));
        });
        child.on("error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });

    const tConc = performance.now();
    try {
      await Promise.all([activePrompt, noMatchPrompt, longMixedPrompt, activePrompt].map(runChild));
    } catch (err) {
      await Promise.allSettled(
        activeChildren
          .filter((c) => c.exitCode === null && c.signalCode === null)
          .map(
            (c) =>
              new Promise((done) => {
                c.once("exit", done);
                c.kill();
                setTimeout(done, 2000);
              }),
          ),
      );
      throw err;
    }
    const concurrent4Ms = Number((performance.now() - tConc).toFixed(2));

    // Cold subprocess startup against the benchmark's isolated tmp config (verify exit code 0)
    const tSub = performance.now();
    const subRes = spawnSync(process.execPath, [binPath, "match", "--config", tmpCfgPath, activePrompt], {
      cwd: frameworkDir,
      timeout: 15000,
      stdio: "pipe",
      env: { ...process.env, BUZZWORDS_DATA: "" },
    });
    const coldSubprocessMs = Number((performance.now() - tSub).toFixed(2));
    if (subRes.error || subRes.status !== 0) {
      throw new Error(`cold subprocess failed (status=${subRes.status}): ${subRes.error?.message ?? subRes.stderr?.toString("utf8")}`);
    }

    sampleRss();
    const peakRssMb = Number((peakRssBytes / (1024 * 1024)).toFixed(2));

    return {
      size,
      corpusKind: size === 24 ? "real-seed-corpus" : "synthetic",
      coldCompileMs,
      indexBytes,
      coldSubprocessMs,
      concurrent4Ms,
      peakRssMb,
      warmActive,
      warmNoMatch,
      warmLongMixed,
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const sizesArg = parseArg("--sizes=");
const sizes = sizesArg
  ? sizesArg.split(",").map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0)
  : [24, 100, 500, 2000];
if (sizes.length === 0) {
  console.error(`[-] Invalid --sizes value: "${sizesArg}" (must contain positive integers)`);
  process.exit(1);
}
const outArg = parseArg("--out=");
const compareArg = parseArg("--compare=");

const results = [];
for (const s of sizes) {
  results.push(await benchSize(s));
}

const report = {
  generatedAt: new Date().toISOString(),
  environment: {
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    cpuModel: os.cpus()[0]?.model ?? "unknown",
    cpuCores: os.cpus().length,
    nodeVersion: process.version,
    warmupIters: WARMUP_ITERS,
    warmIters: WARM_ITERS,
  },
  results,
};

console.log(JSON.stringify(report, null, 2));

if (outArg) {
  const absOut = path.isAbsolute(outArg) ? outArg : path.join(frameworkDir, outArg);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, JSON.stringify(report, null, 2) + "\n", "utf8");
}

if (compareArg) {
  const absCmp = path.isAbsolute(compareArg) ? compareArg : path.join(frameworkDir, compareArg);
  const base = JSON.parse(fs.readFileSync(absCmp, "utf8"));
  const baseBySize = new Map(base.results.map((r) => [r.size, r]));
  const regressions = [];
  for (const r of results) {
    const b = baseBySize.get(r.size);
    if (!b) continue;
    // Flag > 25% p95 regression (with min 10ms slack)
    if (r.warmActive.p95Ms > Math.max(b.warmActive.p95Ms * 1.25, b.warmActive.p95Ms + 10)) {
      regressions.push(`size=${r.size} warmActive p95 ${b.warmActive.p95Ms}ms -> ${r.warmActive.p95Ms}ms`);
    }
    if (r.peakRssMb > Math.max(b.peakRssMb * 1.25, b.peakRssMb + 30)) {
      regressions.push(`size=${r.size} peakRssMb ${b.peakRssMb} -> ${r.peakRssMb}`);
    }
  }
  if (regressions.length > 0) {
    console.error("[-] PERF REGRESSIONS DETECTED:");
    for (const msg of regressions) console.error(`  - ${msg}`);
    process.exit(1);
  }
  console.log("[+] Latency comparison within budget.");
}
