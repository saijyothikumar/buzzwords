import fs from "node:fs";
import path from "node:path";
import { stringify as stringifyYaml } from "yaml";
import type { ApprovalMode } from "../schemas/config.js";
import { HarvestCandidateSchema, type HarvestCandidate } from "../schemas/hooks.js";

export interface LeakCheckResult {
  passed: boolean;
  reasons: string[];
}

const WINDOWS_PATH_RE = /\b[A-Za-z]:\\(?:[^\s\\]+\\)+[^\s\\]*/;
const POSIX_HOME_PATH_RE = /(?:\/Users\/|\/home\/)[^\s/]+/;
const SECRET_RE = /(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|api[_-]?key\s*[:=]\s*["']?[A-Za-z0-9_-]{12,})/i;
const LOCALHOST_RE = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\b/i;

/**
 * Deterministic pre-filter catching obvious project-specific or sensitive
 * leakage before human or reviewer-agent evaluation.
 */
export function checkGeneralizability(candidate: HarvestCandidate): LeakCheckResult {
  const reasons: string[] = [];
  const combined = `${candidate.name}\n${candidate.summary}\n${candidate.rationale}`;

  if (!candidate.generalizable) {
    reasons.push("marked non-generalizable (situational only)");
  }
  if (WINDOWS_PATH_RE.test(combined) || POSIX_HOME_PATH_RE.test(combined)) {
    reasons.push("contains machine-specific absolute file path");
  }
  if (SECRET_RE.test(combined)) {
    reasons.push("contains potential secret or API token");
  }
  if (LOCALHOST_RE.test(combined)) {
    reasons.push("contains localhost URL specific to a local environment");
  }

  return { passed: reasons.length === 0, reasons };
}

export interface StageCandidateOptions {
  parkingDir: string;
  approvalMode: ApprovalMode;
  autoTriggerReviewerAgent: boolean;
  generalizabilityCheck: boolean;
}

export interface StageCandidateResult {
  stagedPath?: string;
  accepted: boolean;
  leakCheck: LeakCheckResult;
  nextAction: string;
}

export function stageHarvestCandidate(
  rawInput: unknown,
  options: StageCandidateOptions,
): StageCandidateResult {
  const candidate = HarvestCandidateSchema.parse(rawInput);
  const leakCheck = options.generalizabilityCheck
    ? checkGeneralizability(candidate)
    : { passed: true, reasons: [] };

  if (!leakCheck.passed) {
    return {
      accepted: false,
      leakCheck,
      nextAction: `Rejected as situational/unsafe: ${leakCheck.reasons.join("; ")}`,
    };
  }

  fs.mkdirSync(options.parkingDir, { recursive: true });
  const fileName = `${candidate.slug}.yaml`;
  const stagedPath = path.join(options.parkingDir, fileName);

  const doc = {
    name: candidate.name,
    slug: candidate.slug,
    domain: candidate.domain,
    ...(candidate.family ? { family: candidate.family } : {}),
    type: "entry",
    kind: candidate.kind,
    priority: candidate.priority,
    applicability: candidate.applicability,
    status: "parked",
    summary: candidate.summary,
    rationale: candidate.rationale,
    aliases: candidate.aliases,
    tags: candidate.tags,
    review_state: {
      approval_mode: options.approvalMode,
      reviewer_agent_requested: options.autoTriggerReviewerAgent,
      approved: false,
      staged_at: new Date().toISOString(),
      ...(candidate.evidenceSessionId ? { session_id: candidate.evidenceSessionId } : {}),
    },
    ...(candidate.sourceUrl ? { source: { url: candidate.sourceUrl } } : {}),
  };

  fs.writeFileSync(stagedPath, stringifyYaml(doc), "utf8");

  const parts = [`Staged parked candidate at ${stagedPath}.`];
  if (options.autoTriggerReviewerAgent) {
    parts.push("Reviewer agent review requested by config.");
  }
  if (options.approvalMode === "mandatory") {
    parts.push("Human approval is MANDATORY before promoting to sources/.");
  } else if (options.approvalMode === "optional") {
    parts.push("Human approval is optional; review recommended before promoting.");
  } else {
    parts.push("Approval mode is off; eligible for promotion after validation.");
  }

  return {
    stagedPath,
    accepted: true,
    leakCheck,
    nextAction: parts.join(" "),
  };
}

export function buildStopHarvestDirective(options: {
  autoTriggerHarvester: boolean;
  autoTriggerReviewerAgent: boolean;
  approvalMode: ApprovalMode;
  maxCandidates: number;
}): string | undefined {
  if (!options.autoTriggerHarvester) return undefined;
  const reviewerLine = options.autoTriggerReviewerAgent
    ? "Auto-trigger a reviewer agent to check each candidate for duplicates and generalizability."
    : "Skip automatic reviewer-agent invocation (disabled in config).";
  const approvalLine =
    options.approvalMode === "mandatory"
      ? "Do NOT modify sources/ without explicit human approval."
      : options.approvalMode === "optional"
        ? "Stage candidates in parking/ and request optional human approval."
        : "Stage validated candidates; approvalMode is off.";
  return [
    `[Buzzwords Harvest] Identify up to ${options.maxCandidates} reusable (non-situational) missing or updated buzzwords from this session.`,
    reviewerLine,
    approvalLine,
  ].join(" ");
}
