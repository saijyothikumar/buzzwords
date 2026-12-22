import type { MatchResult, ScoredMatch } from "../matcher/matcher.js";

export type DetailLevel = "compact" | "standard" | "rich";

export interface FormatChecklistOptions {
  maxItems?: number;
  maxTokens?: number;
  softOverflowPct?: number;
  hardMaxTokens?: number;
  detailLevel?: DetailLevel;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface FormattedChecklistResult {
  text: string;
  emittedUids: string[];
  estimatedTokens: number;
  omittedCount: number;
}

function fitToTokenBudget(text: string, maxTokens: number): string {
  const maxChars = Math.max(0, maxTokens * 4);
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return text.slice(0, maxChars);
  return `${text.slice(0, maxChars - 3).trimEnd()}...`;
}

function formatEdgeHints(m: ScoredMatch): string[] {
  if (!m.relatedEdges || m.relatedEdges.length === 0) return [];
  const grouped = new Map<string, string[]>();
  for (const e of m.relatedEdges) {
    const list = grouped.get(e.type) ?? [];
    list.push(e.to);
    grouped.set(e.type, list);
  }
  return [...grouped.entries()].map(([type, targets]) => `${type}: ${targets.join(", ")}`);
}

function formatEntryBlock(m: ScoredMatch, detailLevel: DetailLevel): string {
  const idLabel = m.node.id ?? m.node.slug;
  const summary = m.node.summary || m.node.name;
  const metaParts: string[] = [m.node.priority];
  if (m.node.applicability) metaParts.push(m.node.applicability);
  if (m.node.fallback) metaParts.push(`fallback ${m.node.fallback}`);
  const edgeHints = formatEdgeHints(m);

  if (detailLevel === "compact") {
    return `- [ ] \`${idLabel}\` — ${summary} (${m.node.priority})`;
  }

  if (detailLevel === "rich") {
    const lines = [
      `- [ ] \`${idLabel}\` **${m.node.name}** (${metaParts.join("; ")})`,
      `  - ${summary}`,
    ];
    if (m.node.scope) lines.push(`  - scope: ${m.node.scope}`);
    if (m.node.effect) lines.push(`  - effect: ${m.node.effect}`);
    for (const hint of edgeHints) {
      lines.push(`  - ${hint}`);
    }
    if (m.node.source?.url || m.node.source?.license) {
      const src = [m.node.source.license, m.node.source.url].filter(Boolean).join(" · ");
      lines.push(`  - source: ${src}`);
    }
    return lines.join("\n");
  }

  const edgeSuffix = edgeHints.length > 0 ? `; ${edgeHints.join("; ")}` : "";
  return `- [ ] \`${idLabel}\` — ${summary} (${metaParts.join("; ")}${edgeSuffix})`;
}

export function formatMicroChecklistDetailed(
  result: MatchResult,
  options: FormatChecklistOptions = {},
): FormattedChecklistResult {
  const {
    maxItems = 10,
    maxTokens = 450,
    softOverflowPct = 0,
    hardMaxTokens,
    detailLevel = "standard",
  } = options;
  const softCeiling = Math.floor(maxTokens * (1 + Math.max(0, softOverflowPct) / 100));
  const hardCeiling = hardMaxTokens !== undefined ? Math.min(hardMaxTokens, Math.max(maxTokens, softCeiling)) : Math.max(maxTokens, softCeiling);

  if (result.dormant) {
    const gapLine =
      result.missingCategories.length > 0
        ? ` Uncovered terms: ${result.missingCategories.join(", ")}.`
        : "";
    const text = fitToTokenBudget(
      `Buzzwords dormant — no matching entries for current request.${gapLine}`,
      maxTokens,
    );
    return { text, emittedUids: [], estimatedTokens: estimateTokens(text), omittedCount: 0 };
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

  const baseText = [...headerLines, ...footerLines].join("\n");
  let tokenCount = estimateTokens(baseText);
  const itemLines: string[] = [];
  const emittedUids: string[] = [];
  const candidates = result.matches.slice(0, maxItems);

  for (const m of candidates) {
    const idLabel = m.node.id ?? m.node.slug;
    const summary = m.node.summary || m.node.name;
    const block = formatEntryBlock(m, detailLevel);
    const blockTokens = estimateTokens(block) + 1;

    if (tokenCount + blockTokens > maxTokens) {
      if (itemLines.length > 0 && tokenCount + blockTokens <= hardCeiling) {
        itemLines.push(block);
        emittedUids.push(m.node.uid);
        tokenCount += blockTokens;
        break;
      }
      if (itemLines.length === 0) {
        const remainingTokens = Math.max(0, hardCeiling - tokenCount);
        const expandRef = `- [ ] \`${idLabel}\` (use \`buzzwords expand ${m.node.uid}\`)`;
        const candidateLine =
          estimateTokens(expandRef) <= remainingTokens
            ? expandRef
            : fitToTokenBudget(`- [ ] \`${idLabel}\` — ${summary}`, remainingTokens);
        if (candidateLine.length > 0 && estimateTokens(candidateLine) <= remainingTokens) {
          itemLines.push(candidateLine);
          emittedUids.push(m.node.uid);
          tokenCount += estimateTokens(candidateLine) + 1;
        }
      }
      break;
    }

    itemLines.push(block);
    emittedUids.push(m.node.uid);
    tokenCount += blockTokens;
  }

  const rawText = [...headerLines, ...itemLines, ...footerLines].join("\n");
  const text = estimateTokens(rawText) > hardCeiling ? fitToTokenBudget(rawText, hardCeiling) : rawText;

  return {
    text,
    emittedUids,
    estimatedTokens: estimateTokens(text),
    omittedCount: Math.max(0, candidates.length - emittedUids.length),
  };
}

export function formatMicroChecklist(
  result: MatchResult,
  options: FormatChecklistOptions = {},
): string {
  return formatMicroChecklistDetailed(result, options).text;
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
