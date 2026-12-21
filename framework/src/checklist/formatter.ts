import type { MatchResult } from "../matcher/matcher.js";

export interface FormatChecklistOptions {
  maxItems?: number;
  maxTokens?: number;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Formats a compact, budgeted Select-mode micro-checklist inspired by
 * motion-pattern-selector and FOUNDATION.md §6.1.
 */
export function formatMicroChecklist(
  result: MatchResult,
  options: FormatChecklistOptions = {},
): string {
  const { maxItems = 10, maxTokens = 450 } = options;

  if (result.dormant) {
    const gapLine =
      result.missingCategories.length > 0
        ? ` Uncovered terms: ${result.missingCategories.join(", ")}.`
        : "";
    return `Buzzwords dormant — no matching entries for current request.${gapLine}`;
  }

  const headerLines = [
    "### Buzzwords Micro-Checklist",
    `- Covered domains: ${result.coveredDomains.join(", ")}`,
  ];
  if (result.missingCategories.length > 0) {
    headerLines.push(`- Missing/uncovered terms: ${result.missingCategories.join(", ")}`);
  }
  if (result.requiredMinimums.length > 0) {
    headerLines.push(`- Family minimums: ${result.requiredMinimums.join(", ")}`);
  }

  const footerLines: string[] = [];
  if (result.excluded.length > 0) {
    const summary = result.excluded
      .map((e) => `${e.domain} (${e.reason})`)
      .join("; ");
    footerLines.push(`- Excluded: ${summary}`);
  }

  const itemLines: string[] = [];
  const baseText = [...headerLines, ...footerLines].join("\n");
  let tokenCount = estimateTokens(baseText);

  for (const m of result.matches.slice(0, maxItems)) {
    const idLabel = m.node.id ?? m.node.slug;
    const summary = m.node.summary || m.node.name;
    const metaParts: string[] = [m.node.priority];
    if (m.node.fallback) metaParts.push(`fallback ${m.node.fallback}`);
    const line = `- [ ] \`${idLabel}\` — ${summary} (${metaParts.join("; ")})`;
    const lineTokens = estimateTokens(line) + 1;
    if (tokenCount + lineTokens > maxTokens && itemLines.length > 0) {
      break;
    }
    itemLines.push(line);
    tokenCount += lineTokens;
  }

  return [...headerLines, ...itemLines, ...footerLines].join("\n");
}

export function formatAuditSkeleton(minimums: string[] = []): string {
  const lines = [
    "### Buzzwords Audit Output Template",
    "",
    "| Severity | ID | Present? | Gate passed? | Fallback present? | Finding |",
    "|---|---|---|---|---|---|",
  ];
  if (minimums.length > 0) {
    lines.push("");
    lines.push(`Required family minimums (apply only when present): ${minimums.join(", ")}`);
  }
  lines.push("");
  lines.push("Severity: `blocker` | `major` | `minor`. Do not invent findings for untouched work.");
  return lines.join("\n");
}
