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
  candidateUids: string[];
  selectedUids: string[];
  deliveredFullUids: string[];
  deliveredReferenceUids: string[];
  deferredUids: string[];
  deliveredDomains: string[];
  deliveredMinimums: string[];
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
    if (m.node.when) lines.push(`  - when: ${m.node.when}`);
    if (m.node.then) lines.push(`  - then: ${m.node.then}`);
    if (m.node.unless) lines.push(`  - unless: ${m.node.unless}`);
    if (m.node.items && m.node.items.length > 0) {
      for (const it of m.node.items) {
        lines.push(`  - item${it.id ? ` \`${it.id}\`` : ""}: ${it.check}${it.severity ? ` (${it.severity})` : ""}`);
      }
    }
    if (m.node.branches) {
      if (m.node.branches.if.length > 0) lines.push(`  - if: ${m.node.branches.if.join("; ")}`);
      if (m.node.branches.then.length > 0) lines.push(`  - then: ${m.node.branches.then.join("; ")}`);
      if (m.node.branches.else.length > 0) lines.push(`  - else: ${m.node.branches.else.join("; ")}`);
    }
    if (m.node.problem) lines.push(`  - problem: ${m.node.problem}`);
    if (m.node.context) lines.push(`  - context: ${m.node.context}`);
    if (m.node.solution) lines.push(`  - solution: ${m.node.solution}`);
    if (m.node.outcome) lines.push(`  - outcome: ${m.node.outcome}`);
    if (m.node.measure) lines.push(`  - measure: ${m.node.measure}${m.node.target ? ` (target: ${m.node.target})` : ""}${m.node.window ? ` [${m.node.window}]` : ""}`);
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
    return {
      text,
      emittedUids: [],
      candidateUids: [],
      selectedUids: [],
      deliveredFullUids: [],
      deliveredReferenceUids: [],
      deferredUids: [],
      deliveredDomains: [],
      deliveredMinimums: [],
      estimatedTokens: estimateTokens(text),
      omittedCount: 0,
    };
  }

  const candidateUids = result.matches.map((m) => m.node.uid);
  const candidates = result.matches.slice(0, maxItems);
  const selectedUids = candidates.map((m) => m.node.uid);

  const footerLines: string[] = [];
  if (result.excluded.length > 0) {
    const summary = result.excluded
      .map((e) => `${e.domain} (${e.reason})`)
      .join("; ");
    footerLines.push(`- Excluded: ${summary}`);
  }

  const collectDeliveredMinimums = (delivered: ScoredMatch[]): string[] => {
    const uidSet = new Set<string>();
    const domQualifiedSet = new Set<string>();
    for (const m of delivered) {
      uidSet.add(m.node.uid.toLowerCase());
      if (m.node.id) domQualifiedSet.add(`${m.node.domain.toLowerCase()}:${m.node.id.toLowerCase()}`);
      domQualifiedSet.add(`${m.node.domain.toLowerCase()}:${m.node.slug.toLowerCase()}`);
    }
    const minSet = new Set<string>();
    for (const m of delivered) {
      for (const min of result.entryMinimums?.[m.node.uid] ?? []) {
        const norm = min.toLowerCase();
        const isDelivered = norm.includes(":")
          ? uidSet.has(norm)
          : domQualifiedSet.has(`${m.node.domain.toLowerCase()}:${norm}`);
        if (isDelivered) minSet.add(min);
      }
    }
    return [...minSet].sort();
  };

  const buildHeader = (delivered: ScoredMatch[]): string[] => {
    const doms = [...new Set(delivered.map((m) => m.node.domain))].sort();
    const lines = ["### Buzzwords Micro-Checklist"];
    if (doms.length > 0) lines.push(`- Covered domains: ${doms.join(", ")}`);
    const mins = collectDeliveredMinimums(delivered);
    if (mins.length > 0) {
      lines.push(`- Family minimums: ${mins.join(", ")}`);
    }
    return lines;
  };

  const renderPackage = (items: Array<{ match: ScoredMatch; line: string; form: "full" | "ref" }>) => {
    const deliveredMatches = items.map((i) => i.match);
    const headerLines = buildHeader(deliveredMatches);
    const text = [...headerLines, ...items.map((i) => i.line), ...footerLines].join("\n");
    const deliveredDomains = [...new Set(deliveredMatches.map((m) => m.node.domain))].sort();
    const deliveredMinimums = collectDeliveredMinimums(deliveredMatches);
    return { text, tokens: estimateTokens(text), deliveredDomains, deliveredMinimums };
  };

  const items: Array<{ match: ScoredMatch; line: string; form: "full" | "ref" }> = [];

  for (const m of candidates) {
    const idLabel = m.node.id ?? m.node.slug;
    const block = formatEntryBlock(m, detailLevel);
    const nextWithFull = renderPackage([...items, { match: m, line: block, form: "full" }]);

    if (nextWithFull.tokens <= maxTokens) {
      items.push({ match: m, line: block, form: "full" });
      continue;
    }

    if (nextWithFull.tokens <= hardCeiling) {
      items.push({ match: m, line: block, form: "full" });
      continue;
    }

    if (items.length === 0) {
      const expandRef = `- [ ] \`${idLabel}\` (use \`buzzwords expand ${m.node.uid}\`)`;
      const nextWithRef = renderPackage([{ match: m, line: expandRef, form: "ref" }]);
      if (nextWithRef.tokens <= hardCeiling) {
        items.push({ match: m, line: expandRef, form: "ref" });
      }
    }
    // Lower-ranked backfill: skip oversized entry and check if a smaller qualified entry fits.
    continue;
  }

  let pkg = renderPackage(items);
  while (items.length > 0 && pkg.tokens > hardCeiling) {
    items.pop();
    pkg = renderPackage(items);
  }

  if (items.length === 0) {
    return {
      text: "",
      emittedUids: [],
      candidateUids,
      selectedUids,
      deliveredFullUids: [],
      deliveredReferenceUids: [],
      deferredUids: selectedUids,
      deliveredDomains: [],
      deliveredMinimums: [],
      estimatedTokens: 0,
      omittedCount: selectedUids.length,
    };
  }

  const deliveredFullUids = items.filter((i) => i.form === "full").map((i) => i.match.node.uid);
  const deliveredReferenceUids = items.filter((i) => i.form === "ref").map((i) => i.match.node.uid);
  const emittedUids = items.map((i) => i.match.node.uid);
  const emittedSet = new Set(emittedUids);
  const deferredUids = selectedUids.filter((uid) => !emittedSet.has(uid));

  return {
    text: pkg.text,
    emittedUids,
    candidateUids,
    selectedUids,
    deliveredFullUids,
    deliveredReferenceUids,
    deferredUids,
    deliveredDomains: pkg.deliveredDomains,
    deliveredMinimums: pkg.deliveredMinimums,
    estimatedTokens: pkg.tokens,
    omittedCount: deferredUids.length,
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
