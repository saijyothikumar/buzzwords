#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { detectHarness, formatHookOutput, normalizeHookInput } from "./adapters/harness.js";
import { formatAuditSkeleton } from "./checklist/formatter.js";
import { loadConfig } from "./config/loader.js";
import { checkGeneralizabilityWithDecision } from "./decision/gemini-decision.js";
import { compileGraph, loadCompiledGraph } from "./graph/compiler.js";
import { checkGeneralizability, checkPrivacy, stageHarvestCandidate } from "./harvester/harvester.js";
import { handleHookEvent } from "./hooks/handlers.js";
import { matchQuery } from "./matcher/matcher.js";
import { formatSelection, runSelection } from "./matcher/pipeline.js";
import { HookEventNameSchema } from "./schemas/config.js";
import { ENGINE_VERSION } from "./schemas/graph.js";
import { HarvestCandidateSchema, ProbeSuiteSchema } from "./schemas/hooks.js";
import {
  findTraceById,
  readRecentTraces,
  readTelemetrySummary,
  recordFeedback,
  type FeedbackVerdict,
} from "./telemetry/logger.js";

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
    }, Math.max(100, timeoutMs));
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
  const isAdvisoryHook = command === "hook" && config.hooks.mode === "advisory";

  try {
    await runCommand(command, positionals, flags, asJson, config);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    if (isAdvisoryHook) {
      console.log(JSON.stringify({}));
      process.exitCode = 0;
    } else {
      process.exitCode = 1;
    }
  }
}

async function runCommand(
  command: string,
  positionals: string[],
  flags: Record<string, string | boolean>,
  asJson: boolean,
  config: ReturnType<typeof loadConfig>,
): Promise<void> {

  switch (command) {
    case "doctor": {
      const graph = loadCompiledGraph(config.resolvedPaths.indexDir);
      const adapter = detectHarness(config.harness.adapter);
      const telemetry = readTelemetrySummary(config.resolvedPaths.telemetryFile);
      const report = {
        engineVersion: ENGINE_VERSION,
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
      const graph = compileGraph({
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

    case "expand": {
      const target = positionals[0]?.trim();
      if (!target) {
        console.error("Usage: buzzwords expand <uid|id|slug> [--json]");
        process.exitCode = 1;
        return;
      }
      const graph = compileGraph({
        sourcesDir: config.resolvedPaths.sourcesDir,
        indexDir: config.resolvedPaths.indexDir,
        overrides: config.parsers.overrides,
      }).graph;
      const needle = target.toLowerCase();
      const matches = graph.nodes.filter(
        (n) =>
          n.uid.toLowerCase() === needle ||
          n.id?.toLowerCase() === needle ||
          n.slug.toLowerCase() === needle,
      );
      if (matches.length === 0) {
        console.error(`No node found for "${target}"`);
        process.exitCode = 1;
        return;
      }
      const expanded = matches.map((node) => ({
        node,
        outgoing: graph.edges.filter((e) => e.from === node.uid),
        incoming: graph.edges.filter((e) => e.to === node.uid),
        inactiveWarning:
          node.status === "active"
            ? undefined
            : `Status is "${node.status}" — inspect intentionally; do not auto-inject as active guidance.`,
      }));
      if (asJson) {
        console.log(JSON.stringify(expanded, null, 2));
        return;
      }
      for (const item of expanded) {
        const n = item.node;
        const lines = [
          `### \`${n.uid}\` — ${n.name}`,
          `- Status: ${n.status} | Priority: ${n.priority}${n.applicability ? ` | Applicability: ${n.applicability}` : ""} | Kind: ${n.kind}`,
        ];
        if (item.inactiveWarning) lines.push(`- WARNING: ${item.inactiveWarning}`);
        if (n.summary) lines.push(`- Summary: ${n.summary}`);
        if (n.scope) lines.push(`- Scope: ${n.scope}`);
        if (n.effect) lines.push(`- Effect: ${n.effect}`);
        if (n.fallback) lines.push(`- Fallback: ${n.fallback}`);
        if (n.aliases.length > 0) lines.push(`- Aliases: ${n.aliases.join(", ")}`);
        if (item.outgoing.length > 0) {
          lines.push(`- Outgoing: ${item.outgoing.map((e) => `${e.type} -> ${e.to}`).join("; ")}`);
        }
        if (item.incoming.length > 0) {
          lines.push(`- Incoming: ${item.incoming.map((e) => `${e.from} -> ${e.type}`).join("; ")}`);
        }
        lines.push(`- Source: ${n.filePath}:${n.lineStart}`);
        console.log(lines.join("\n"));
      }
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

      if (config.decision.enabled && config.decision.useFor.generalizability) {
        const candidate = HarvestCandidateSchema.parse(rawData);
        const detCheck = config.review.generalizabilityCheck
          ? checkGeneralizability(candidate)
          : checkPrivacy(candidate);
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
      const graph = compileGraph({
        sourcesDir: config.resolvedPaths.sourcesDir,
        indexDir: config.resolvedPaths.indexDir,
        overrides: config.parsers.overrides,
      }).graph;
      const results = suite.cases.map((tc) => {
        const res = matchQuery(graph, tc.prompt, {
          maxItems: config.selection.maxChecklistItems,
          minScore: config.selection.minScore,
          includeDomains: config.selection.includeDomains,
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

    case "trace": {
      const limit = Number(typeof flags.limit === "string" ? flags.limit : 20);
      const id = typeof flags.id === "string" ? flags.id : undefined;
      const graph = loadCompiledGraph(config.resolvedPaths.indexDir);
      const currentRev = graph?.meta.sourceHash.slice(0, 12);
      const nodeByUid = new Map((graph?.nodes ?? []).map((n) => [n.uid, n]));

      if (id) {
        const found = findTraceById(config.resolvedPaths.telemetryFile, id);
        if (!found) {
          console.error(`Trace not found: ${id}`);
          process.exitCode = 1;
          return;
        }
        const revisionMatches = Boolean(currentRev && found.graphRevision === currentRev);
        const resolvedRankings = (found.rankings ?? []).map(([uid, rank, score, reason]) => ({
          uid,
          rank,
          score,
          reason,
          ...(revisionMatches && nodeByUid.has(uid) ? { name: nodeByUid.get(uid)!.name } : {}),
        }));
        console.log(JSON.stringify({ ...found, revisionMatches, resolvedRankings }, null, 2));
        return;
      }

      const summary = readTelemetrySummary(config.resolvedPaths.telemetryFile);
      const recent = readRecentTraces(
        config.resolvedPaths.telemetryFile,
        Number.isFinite(limit) && limit > 0 ? limit : 20,
      );
      console.log(JSON.stringify({ summary, recent }, null, 2));
      return;
    }

    case "feedback": {
      const traceId = typeof flags.trace === "string" ? flags.trace : "";
      const uid = typeof flags.uid === "string" ? flags.uid : "";
      const verdict = typeof flags.verdict === "string" ? flags.verdict : "";
      const validVerdicts = new Set<FeedbackVerdict>([
        "useful",
        "irrelevant",
        "missing_detail",
        "contradictory",
        "applied",
      ]);
      if (!traceId || !uid || !validVerdicts.has(verdict as FeedbackVerdict)) {
        console.error(
          "Usage: buzzwords feedback --trace <id> --uid <uid> --verdict <useful|irrelevant|missing_detail|contradictory|applied>",
        );
        process.exitCode = 1;
        return;
      }
      recordFeedback(config.resolvedPaths.telemetryFile, true, {
        traceId,
        uid,
        verdict: verdict as FeedbackVerdict,
      });
      console.log(JSON.stringify({ ok: true, traceId, uid, verdict }));
      return;
    }

    default:
      console.error("Unknown command \"" + command + "\". Available: doctor, build, match, expand, audit, hook, harvest, probe, trace, feedback");
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  if (process.argv[2] === "hook") {
    console.log(JSON.stringify({}));
    process.exitCode = 0;
  } else {
    process.exitCode = 1;
  }
});
