#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { formatAuditSkeleton } from "./checklist/formatter.js";
import { loadConfig } from "./config/loader.js";
import { resolveCliDataDir, withRuntimePaths } from "./config/runtime-paths.js";
import { evaluateSuite } from "./eval/runner.js";
import { checkGeneralizabilityWithDecision } from "./decision/gemini-decision.js";
import { compileGraph, loadCompiledGraph } from "./graph/compiler.js";
import { checkGeneralizability, checkPrivacy, stageHarvestCandidate } from "./harvester/harvester.js";
import { isHostHookInvocation, runHostHookCommand } from "./hosts/hook-command.js";
import { formatSelection, runSelection } from "./matcher/pipeline.js";
import { ENGINE_VERSION } from "./schemas/graph.js";
import { HarvestCandidateSchema, ProbeSuiteSchema } from "./schemas/hooks.js";
import {
  findTraceById,
  readRecentTraces,
  readTelemetrySummary,
  recordFeedback,
  type FeedbackVerdict,
} from "./telemetry/logger.js";

const BOOLEAN_FLAGS = new Set(["json", "force", "check", "strict", "deterministic", "help"]);

export function parseArgs(argv: string[]): {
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
      const eqIdx = key.indexOf("=");
      if (eqIdx !== -1) {
        flags[key.slice(0, eqIdx)] = key.slice(eqIdx + 1);
        continue;
      }
      if (BOOLEAN_FLAGS.has(key)) {
        flags[key] = true;
        continue;
      }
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

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (isHostHookInvocation(argv)) {
    await runHostHookCommand(argv);
    return;
  }

  const { command, positionals, flags } = parseArgs(argv);
  const configPath = typeof flags.config === "string" ? flags.config : undefined;
  const asJson = Boolean(flags.json);
  const baseConfig = loadConfig(configPath);
  const isBundled = path.basename(fileURLToPath(import.meta.url)) === "buzzwords.mjs";
  const config =
    !configPath && (Boolean(process.env.BUZZWORDS_DATA?.trim()) || isBundled)
      ? withRuntimePaths(baseConfig, { dataDir: resolveCliDataDir(), projectDir: process.cwd() })
      : baseConfig;

  try {
    await runCommand(command, positionals, flags, asJson, config);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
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
      const telemetry = readTelemetrySummary(config.resolvedPaths.telemetryFile);
      const report = {
        engineVersion: ENGINE_VERSION,
        configPath: config.configPath,
        sourcesDirExists: fs.existsSync(config.resolvedPaths.sourcesDir),
        sourcesDir: config.resolvedPaths.sourcesDir,
        projectSourcesDir: config.resolvedPaths.projectSourcesDir ?? null,
        indexDir: config.resolvedPaths.indexDir,
        stateDir: config.resolvedPaths.stateDir,
        indexPresent: Boolean(graph),
        indexStats: graph?.meta.stats ?? null,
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

    case "lint": {
      const graph = compileGraph({
        sourcesDir: config.resolvedPaths.sourcesDir,
        indexDir: config.resolvedPaths.indexDir,
        overrides: config.parsers.overrides,
      }).graph;
      const issues = [...graph.diagnostics];
      for (const node of graph.nodes) {
        if (!node.summary?.trim() && node.type === "entry") {
          issues.push({
            code: "MISSING_SUMMARY",
            severity: "error",
            message: `Entry "${node.uid}" is missing a summary.`,
            filePath: node.filePath,
            uid: node.uid,
          });
        }
        if (node.applicability === "exception" && node.related.length === 0 && node.dependsOn.length === 0) {
          issues.push({
            code: "ORPHAN_EXCEPTION",
            severity: "warning",
            message: `Exception "${node.uid}" should link the rule it overrides.`,
            filePath: node.filePath,
            uid: node.uid,
          });
        }
        if (node.type === "family" && node.tags.includes("interactive") && node.minimums.length === 0) {
          issues.push({
            code: "MISSING_MINIMUMS",
            severity: "warning",
            message: `Interactive family "${node.uid}" declares no minimums.`,
            filePath: node.filePath,
            uid: node.uid,
          });
        }
      }
      const errors = issues.filter((d) => d.severity === "error");
      console.log(JSON.stringify({ ok: errors.length === 0, errors: errors.length, issues }, null, 2));
      if (errors.length > 0) process.exitCode = 1;
      return;
    }

    case "eval":
    case "probe": {
      const probeFile = positionals[0];
      if (!probeFile) {
        console.error(`Usage: buzzwords ${command} <suite.yaml|suite.json> [--json]`);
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
      const report = evaluateSuite(graph, suite, {
        maxItems: config.selection.maxChecklistItems,
        minScore: config.selection.minScore,
        includeDomains: config.selection.includeDomains,
        excludeDomains: config.selection.excludeDomains,
        includeExperimental: config.selection.includeExperimental,
      });
      console.log(JSON.stringify(report, null, 2));
      if (command === "probe" && report.all.passed < report.all.total) {
        process.exitCode = 1;
      }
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
      console.error("Unknown command \"" + command + "\". Available: doctor, build, lint, match, expand, audit, harvest, eval, probe, trace, feedback");
      process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
