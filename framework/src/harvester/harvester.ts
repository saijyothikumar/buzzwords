import fs from "node:fs";
import path from "node:path";
import { stringify as stringifyYaml } from "yaml";
import type { ApprovalMode } from "../schemas/config.js";
import { HarvestCandidateSchema, type HarvestCandidate } from "../schemas/hooks.js";

export interface LeakCheckResult {
  passed: boolean;
  reasons: string[];
}

const WINDOWS_PATH_RE = /(?:(?:\b[A-Za-z]:[\\/][^\s"'`<>|]*)|(?:\\\\[A-Za-z0-9._-]+\\[A-Za-z0-9._$-]+\\[^\s"'`<>|]*))/;
const POSIX_HOME_PATH_RE = /(?:\/Users\/|\/home\/)[^\s/]+/;
const POSIX_PRIVATE_PATH_RE = /(?:^|[\s"'`(])\/(?:srv|root|mnt|private)\/[A-Za-z0-9._-]+/;
const SECRET_RE = /(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,}|hf_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{12,}|-----BEGIN\s+(?:[A-Z0-9 ]+\s+)?PRIVATE\s+KEY-----|(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]\s*["']?(?!process\.env\.|YOUR_[A-Z_]+|<[^>]+>|required\b|example\b)[A-Za-z0-9._~+/=-]{12,})/i;
const DB_URI_CRED_RE = /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|ftp|sftp|ssh|ldap|smtp):\/\/[^/\s@]*:[^/\s@]+@/i;
const URL_USERINFO_RE = /\bhttps?:\/\/[^/\s@]*:[^/\s@]+@/i;
const LOCALHOST_RE = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?\b/i;

function collectCandidateText(candidate: HarvestCandidate): string {
  return [
    candidate.name,
    candidate.slug,
    candidate.domain,
    candidate.family ?? "",
    candidate.summary,
    candidate.rationale,
    ...candidate.aliases,
    ...candidate.tags,
    candidate.sourceUrl ?? "",
    candidate.evidenceSessionId ?? "",
  ].join("\n");
}

export function checkPrivacy(candidate: HarvestCandidate): LeakCheckResult {
  const reasons: string[] = [];
  const combined = collectCandidateText(candidate);

  if (
    WINDOWS_PATH_RE.test(combined) ||
    POSIX_HOME_PATH_RE.test(combined) ||
    POSIX_PRIVATE_PATH_RE.test(combined)
  ) {
    reasons.push("contains machine-specific absolute file path");
  }
  if (SECRET_RE.test(combined) || DB_URI_CRED_RE.test(combined) || URL_USERINFO_RE.test(combined)) {
    reasons.push("contains potential secret, credential URI, or API token");
  }
  if (LOCALHOST_RE.test(combined)) {
    reasons.push("contains localhost URL specific to a local environment");
  }

  return { passed: reasons.length === 0, reasons };
}

export function checkGeneralizability(candidate: HarvestCandidate): LeakCheckResult {
  const privacy = checkPrivacy(candidate);
  const reasons = [...privacy.reasons];
  if (!candidate.generalizable) {
    reasons.unshift("marked non-generalizable (situational only)");
  }
  return { passed: reasons.length === 0, reasons };
}

export interface StageCandidateOptions {
  parkingDir: string;
  approvalMode: ApprovalMode;
  autoTriggerReviewerAgent: boolean;
  generalizabilityCheck: boolean;
  allowUpdate?: boolean;
}

export interface StageCandidateResult {
  stagedPath?: string;
  accepted: boolean;
  leakCheck: LeakCheckResult;
  nextAction: string;
}

function resolveSafeStagedPath(parkingDir: string, fileName: string): string {
  fs.mkdirSync(parkingDir, { recursive: true });
  const baseReal = fs.realpathSync(parkingDir);
  const candidatePath = path.resolve(baseReal, fileName);
  const prefix = baseReal.endsWith(path.sep) ? baseReal : `${baseReal}${path.sep}`;
  if (!candidatePath.startsWith(prefix)) {
    throw new Error(`Refused unsafe staging path outside parking directory: ${fileName}`);
  }
  if (fs.existsSync(candidatePath) && fs.lstatSync(candidatePath).isSymbolicLink()) {
    throw new Error(`Refused symbolic link target in parking directory: ${fileName}`);
  }
  return candidatePath;
}

export function stageHarvestCandidate(
  rawInput: unknown,
  options: StageCandidateOptions,
): StageCandidateResult {
  const candidate = HarvestCandidateSchema.parse(rawInput);
  const leakCheck = options.generalizabilityCheck
    ? checkGeneralizability(candidate)
    : checkPrivacy(candidate);

  if (!leakCheck.passed) {
    return {
      accepted: false,
      leakCheck,
      nextAction: `Rejected as situational/unsafe: ${leakCheck.reasons.join("; ")}`,
    };
  }

  const fileName = `${candidate.domain.toLowerCase()}--${candidate.slug.toLowerCase()}.yaml`;
  const stagedPath = resolveSafeStagedPath(options.parkingDir, fileName);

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

  try {
    fs.writeFileSync(stagedPath, stringifyYaml(doc), {
      encoding: "utf8",
      flag: options.allowUpdate ? "w" : "wx",
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") {
      return {
        accepted: false,
        leakCheck,
        nextAction: `Candidate "${candidate.domain}:${candidate.slug}" already exists at ${stagedPath}. Pass allowUpdate to modify it explicitly.`,
      };
    }
    throw err;
  }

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
