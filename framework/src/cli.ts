#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { detectHarness, formatHookOutput, normalizeHookInput } from "./adapters/harness.js";
import { formatAuditSkeleton } from "./checklist/formatter.js";
import { loadConfig } from "./config/loader.js";
import { checkGeneralizabilityWithDecision } from "./decision/gemini-decision.js";
import { compileGraph, loadCompiledGraph } from "./graph/compiler.js";
import { checkGeneralizability, stageHarvestCandidate } from "./harvester/harvester.js";
import { handleHookEvent } from "./hooks/handlers.js";
import { matchQuery } from "./matcher/matcher.js";
import { formatSelection, runSelection } from "./matcher/pipeline.js";
import { HookEventNameSchema } from "./schemas/config.js";
import { HarvestCandidateSchema, ProbeSuiteSchema } from "./schemas/hooks.js";
import { readTelemetrySummary } from "./telemetry/logger.js";

function parseArgs(argv: string[]): {
  command: string;
  positionals: string[];
  flags: Record<string, string | boolean>;
} {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positionals.push(arg);
    }
  }
  return {
    command: positionals[0] ?? "doctor",
    positionals: positionals.slice(1),
    flags,
  };
}

async function readStdinText(timeoutMs: number): Promise<string> {
  if (process.stdin.isTTY) return "";
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      process.stdin.removeAllListeners();
      resolve(Buffer.concat(chunks).toString("utf8"));
    }, Math.min(timeoutMs, 2000));
    process.stdin.on("data", (c) => chunks.push(Buffer.from(c)));
    process.stdin.on("end", () => {
      clearTimeout(timer);
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    process.stdin.on("error", () => {
      clearTimeout(timer);
      resolve("");
    });
  });
}

async function main(): Promise<void> {
  const { command, positionals, flags } = parseArgs(process.argv.slice(2));
  const configPath = typeof flags.config === "string" ? flags.config : undefined;
  const asJson = Boolean(flags.json);
  const config = loadConfig(configPath);

  switch (command) {
    case "doctor": {
      const graph = loadCompiledGraph(config.resolvedPaths.indexDir);
      const adapter = detectHarness(config.harness.adapter);
      const telemetry = readTelemetrySummary(config.resolvedPaths.telemetryFile);
      const report = {
        engineVersion: "0.1.0",
        configPath: config.configPath,
        sourcesDirExists: fs.existsSync(config.resolvedPaths.sourcesDir),
        sourcesDir: config.resolvedPaths.sourcesDir,
        indexDir: config.resolvedPaths.indexDir,
        indexPresent: Boolean(graph),
        indexStats: graph?.meta.stats ?? null,
        detectedAdapter: adapter,
        hookMode: config.hooks.mode,
        approvalMode: config.review.approvalMode,
        decisionEnabled: config.decision.enabled,
        decisionModel: config.decision.model,
        decisionKeyPresent: Boolean(process.env[config.decision.apiKeyEnvVar]?.trim()),
        telemetryEvents: telemetry.totalEvents,
      };
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    case "build": {
      const force = Boolean(flags.force);
      const result = compileGraph({
        sourcesDir: config.resolvedPaths.sourcesDir,
        indexDir: config.resolvedPaths.indexDir,
        overrides: config.parsers.overrides,
        force,
      });
      if (asJson) {
        console.log(JSON.stringify({ skipped: result.skipped, meta: result.graph.meta, diagnostics: result.graph.diagnostics }, null, 2));
      } else {
        const s = result.graph.meta.stats;
        console.log(
          `${result.skipped ? "[SKIP] Index already up to date" : "[OK] Compiled graph index"} — ${s.domains} domain(s), ${s.nodes} node(s), ${s.edges} edge(s), ${s.parked} parked, ${s.diagnostics} diagnostic(s).`,
        );
      }
      return;
    }

    case "match": {
      const query = positionals.join(" ").trim();
      if (!query) {
        console.error("Usage: buzzwords match <query> [--json]");
        process.exitCode = 1;
        return;
      }
      const graph =
        loadCompiledGraph(config.resolvedPaths.indexDir) ??
        compileGraph({
          sourcesDir: config.resolvedPaths.sourcesDir,
          indexDir: config.resolvedPaths.indexDir,
          overrides: config.parsers.overrides,
        }).graph;
      const match = await runSelection(graph, query, config);
      if (asJson) {
        console.log(JSON.stringify(match, null, 2));
      } else {
        console.log(formatSelection(match, config));
      }
      return;
    }

    case "audit": {
      const minimums = positionals;
      console.log(formatAuditSkeleton(minimums));
      return;
    }

    case "hook": {
      const eventRaw = positionals[0] ?? "";
      const eventParsed = HookEventNameSchema.safeParse(eventRaw);
      if (!eventParsed.success) {
        console.error(`Unknown hook event: "${eventRaw}"`);
        process.exitCode = config.hooks.mode === "strict" ? 1 : 0;
        return;
      }
      const stdinText = await readStdinText(config.hooks.timeoutMs);
      let rawPayload: Record<string, unknown> = {};
      if (stdinText.trim()) {
        try {
          const parsed = JSON.parse(stdinText);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            rawPayload = parsed as Record<string, unknown>;
          }
        } catch {
          rawPayload = {};
        }
      }
      const adapter = detectHarness(config.harness.adapter, process.env, rawPayload);
      const input = normalizeHookInput(eventParsed.data, rawPayload);
      const output = await handleHookEvent(input, config);
      const wire = formatHookOutput(adapter, eventParsed.data, output);
      console.log(JSON.stringify(wire));
      return;
    }

    case "harvest": {
      const inputPath = positionals[0];
      if (!inputPath) {
        console.error("Usage: buzzwords harvest <candidate.json|candidate.yaml>");
        process.exitCode = 1;
        return;
      }
      const abs = path.resolve(inputPath);
      const rawText = fs.readFileSync(abs, "utf8");
      const rawData = abs.toLowerCase().endsWith(".json")
        ? JSON.parse(rawText)
        : parseYaml(rawText);

      // Privacy order: deterministic secret/path check ALWAYS runs before any external API call.
      if (config.decision.enabled && config.decision.useFor.generalizability) {
        const candidate = HarvestCandidateSchema.parse(rawData);
        const detCheck = config.review.generalizabilityCheck
          ? checkGeneralizability(candidate)
          : { passed: true, reasons: [] };
        if (detCheck.passed) {
          const semCheck = await checkGeneralizabilityWithDecision(config.decision, candidate);
          if (semCheck && !semCheck.reusable) {
            console.log(
              JSON.stringify(
                {
                  accepted: false,
                  leakCheck: detCheck,
                  decisionCheck: semCheck,
                  nextAction: `Rejected by ${config.decision.model} generalizability check (p=${semCheck.probability.toFixed(2)} < ${config.decision.confidenceThreshold}).`,
                },
                null,
                2,
              ),
            );
            process.exitCode = 1;
            return;
          }
        }
      }

      const staged = stageHarvestCandidate(rawData, {
        parkingDir: config.resolvedPaths.parkingDir,
        approvalMode: config.review.approvalMode,
        autoTriggerReviewerAgent: config.review.autoTriggerReviewerAgent,
        generalizabilityCheck: config.review.generalizabilityCheck,
      });
      console.log(JSON.stringify(staged, null, 2));
      if (!staged.accepted) process.exitCode = 1;
      return;
    }

    case "probe": {
      const probeFile = positionals[0];
      if (!probeFile) {
        console.error("Usage: buzzwords probe <probes.yaml|probes.json>");
        process.exitCode = 1;
        return;
      }
      const abs = path.resolve(probeFile);
      const rawText = fs.readFileSync(abs, "utf8");
      const suite = ProbeSuiteSchema.parse(
        abs.toLowerCase().endsWith(".json") ? JSON.parse(rawText) : parseYaml(rawText),
      );
      const graph =
        loadCompiledGraph(config.resolvedPaths.indexDir) ??
        compileGraph({
          sourcesDir: config.resolvedPaths.sourcesDir,
          indexDir: config.resolvedPaths.indexDir,
          overrides: config.parsers.overrides,
        }).graph;
      const results = suite.cases.map((tc) => {
        const res = matchQuery(graph, tc.prompt, {
          maxItems: config.selection.maxChecklistItems,
          minScore: config.selection.minScore,
          excludeDomains: [...config.selection.excludeDomains, ...tc.excludeDomains],
          includeExperimental: config.selection.includeExperimental,
        });
        const gotIds = res.matches.map((m) => m.node.id ?? m.node.slug);
        const failures: string[] = [];
        for (const inc of tc.expectInclude) {
          if (!gotIds.includes(inc)) failures.push(`missing expected "${inc}"`);
        }
        for (const exc of tc.expectExclude) {
          if (gotIds.includes(exc)) failures.push(`unexpected "${exc}"`);
        }
        if (tc.expectDormant !== undefined && res.dormant !== tc.expectDormant) {
          failures.push(`expected dormant=${tc.expectDormant}, got ${res.dormant}`);
        }
        if (tc.expectDomains) {
          for (const dom of tc.expectDomains) {
            if (!res.coveredDomains.includes(dom)) {
              failures.push(`missing expected domain "${dom}"`);
            }
          }
        }
        return { name: tc.name, type: tc.type, passed: failures.length === 0, failures, gotIds };
      });
      const failed = results.filter((r) => !r.passed).length;
      console.log(JSON.stringify({ suite: suite.name, passed: results.length - failed, failed, results }, null, 2));
      if (failed > 0) process.exitCode = 1;
      return;
    }

    default:
      console.error(`Unknown command "${command}". Available: doctor, build, match, audit, hook, harvest, probe`);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
