/**
 * Conservative tokenizer & clause/negation helper for M2 discovery/ranking and M3 activation.
 * Keeps negation words & positions for phrase/proximity checks without a sprawling engineering blacklist.
 */

export const FUNCTION_STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "else", "when", "while", "where", "which",
  "who", "whom", "whose", "what", "why", "how", "that", "this", "these", "those", "it", "its",
  "is", "am", "are", "was", "were", "be", "been", "being", "do", "does", "did", "done",
  "have", "has", "had", "will", "would", "shall", "should", "can", "could", "may", "might", "must",
  "to", "of", "in", "on", "at", "by", "for", "with", "from", "into", "onto", "over", "under",
  "about", "after", "before", "between", "through", "during", "above", "below", "up", "down",
  "out", "off", "again", "further", "once", "here", "there", "all", "any", "both", "each",
  "few", "more", "most", "other", "some", "such", "than", "too", "very", "just", "also", "so",
  "as", "my", "your", "our", "their", "his", "her", "we", "you", "they", "he", "she", "me", "us",
]);

export const NEGATION_WORDS = new Set([
  "not", "no", "never", "without", "dont", "don't", "doesnt", "doesn't", "didnt", "didn't",
  "isnt", "isn't", "arent", "aren't", "wont", "won't", "cant", "can't", "skip", "ignore", "avoid",
]);

/**
 * Small closed set of generic English verbs/fillers (never domain concepts) that cannot by themselves
 * establish automatic multi-term activation without a real domain noun, signal phrase, or proximity hit.
 */
export const GENERIC_FILLER_TERMS = new Set([
  "add", "added", "also", "always", "another", "build", "change", "changed", "changes",
  "check", "create", "created", "different", "fix", "fixed", "get", "instead", "just",
  "keep", "make", "need", "never", "new", "old", "put", "remove", "removed", "right",
  "run", "same", "set", "show", "shows", "stay", "still", "take", "try", "update",
  "updated", "updates", "use", "used", "using", "want", "work", "works", "write", "written",
]);

export const TECH_TOKEN_RE =
  /(?:@[a-z0-9_.-]+\/[a-z0-9_.-]+|[a-z0-9]+\+\+|[a-z0-9]+#|\.[a-z][a-z0-9]+|http\/[123]|node\.js|next\.js|vue\.js|nuxt\.js|angular\.js|express\.js|[a-z]{2,5}-\d{2,4}|ng\d{4}|rfc\s?\d{3,5})/gi;

export interface OrderedToken {
  term: string;
  pos: number;
  isStop: boolean;
  isNegation: boolean;
}

export function normalizePhraseText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

export function tokenizeOrdered(text: string): OrderedToken[] {
  const lower = text.toLowerCase();
  const rawParts = lower
    .replace(/([a-z0-9])['’]([a-z])/g, "$1$2")
    .split(/[^a-z0-9_+\-#./@]+/)
    .filter(Boolean);

  const out: OrderedToken[] = [];
  let pos = 0;
  for (const part of rawParts) {
    const clean = part.replace(/^[./-]+|[.,;:!?\-/]+$/g, "");
    if (!clean) continue;
    const isNegation = NEGATION_WORDS.has(clean);
    const isStop = FUNCTION_STOP_WORDS.has(clean) && !isNegation;
    if (clean.length >= 2 || clean === "c") {
      out.push({ term: clean, pos: pos++, isStop, isNegation });
    }
    // Preserve hyphen sub-tokens for matching without duplicating exact token
    if (clean.includes("-") && !/^[a-z]{2,5}-\d{2,4}$/i.test(clean) && !clean.startsWith("@")) {
      for (const sub of clean.split("-")) {
        if (sub.length >= 3) {
          out.push({ term: sub, pos: pos - 1, isStop: FUNCTION_STOP_WORDS.has(sub), isNegation: NEGATION_WORDS.has(sub) });
        }
      }
    }
  }
  return out;
}

export function tokenizeLexical(text: string): string[] {
  const out = new Set<string>();
  const lower = text.toLowerCase();
  const tech = lower.match(TECH_TOKEN_RE);
  if (tech) {
    for (const t of tech) {
      const clean = t.replace(/\s+/g, "").replace(/[.,;:!?]+$/, "");
      if (clean.length >= 2) out.add(clean);
    }
  }
  for (const tok of tokenizeOrdered(text)) {
    if (!tok.isStop && !tok.isNegation && tok.term.length >= 3) {
      out.add(tok.term);
    }
  }
  return [...out];
}

/** Light conservative singularization for lexical fallback only (never aggressive stemming). */
export function lightSingular(term: string): string {
  if (term.length <= 4) return term;
  if (term.endsWith("ies")) return term.slice(0, -3) + "y";
  if (/(?:sses|shes|ches|xes|zes)$/.test(term)) return term.slice(0, -2);
  if (term.endsWith("s") && !term.endsWith("ss") && !term.endsWith("us") && !term.endsWith("is")) {
    return term.slice(0, -1);
  }
  return term;
}

export function extractClauses(text: string): string[] {
  return text
    .split(/(?:[.!?;]+|\b(?:but|and then|instead|however|while)\b|,)/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
}

/** Detect IDs explicitly quoted as textual references (e.g. 'RPT-05', "RPT-05", `RPT-05`). */
export function extractQuotedIdentifiers(text: string): Set<string> {
  const quoted = new Set<string>();
  const re = /['"`]([A-Za-z]{2,6}-\d{2,4})['"`]/g;
  for (const m of text.matchAll(re)) {
    if (m[1]) quoted.add(m[1].toLowerCase());
  }
  return quoted;
}

/** Check whether text appears to be a meta-discussion/glossary question about a quoted ID rather than applying it. */
export function isMetaReferenceQuery(text: string, idLower: string): boolean {
  const quoted = extractQuotedIdentifiers(text);
  if (!quoted.has(idLower)) return false;
  const escapedId = idLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const quotedIdRe = new RegExp(`['"\`]${escapedId}['"\`]`, "i");
  const clauses = extractClauses(text);
  const relevantClauses = clauses.filter((c) => quotedIdRe.test(c));
  const scopes = relevantClauses.length > 0 ? relevantClauses : [text];
  const metaVerbRe = /\b(?:what does|what is|mean|meaning|explain|docs index|glossary|phrase|wording|mention|reference|quote)\b/i;
  const directMutateIdRe = new RegExp(`\\b(?:remove|delete|drop|rename)\\s+(?:entry\\s+|rule\\s+|id\\s+)?['"\`]${escapedId}['"\`]`, "i");
  const metaDocContextRe = /\b(?:docs?|index|glossary|list|catalog|pack|registry)\b/i;
  return scopes.some(
    (c) =>
      metaVerbRe.test(c) ||
      directMutateIdRe.test(c) ||
      (/\b(?:remove|delete|drop|rename)\b/i.test(c) && metaDocContextRe.test(c)),
  );
}

/** Detect whether a clause containing matching terms is explicitly negated (e.g., "not modifying any SQL queries"). */
export function isClauseNegatedForTerms(clauses: string[], matchTerms: string[]): boolean {
  if (matchTerms.length === 0) return false;
  const termSet = new Set(matchTerms.map((t) => t.toLowerCase()));
  let sawMatch = false;
  let allNegated = true;
  for (const clause of clauses) {
    const ordered = tokenizeOrdered(clause);
    const hitPositions = ordered.filter((t) => termSet.has(t.term)).map((t) => t.pos);
    if (hitPositions.length === 0) continue;
    sawMatch = true;
    const negPositions = ordered.filter((t) => t.isNegation).map((t) => t.pos);
    // Require hp > np (strictly after negation) so hyphenated sub-tokens at the same pos (e.g. "skip-link") never self-negate
    const clauseNeg = negPositions.some((np) => hitPositions.some((hp) => hp > np && hp - np <= 6));
    if (!clauseNeg) allNegated = false;
  }
  return sawMatch && allNegated;
}

/** Check phrase proximity within a window of ordered non-stop tokens. */
export function phraseProximityScore(queryTokens: OrderedToken[], phraseText: string, maxWindow = 6): number {
  const pTokens = tokenizeOrdered(phraseText).filter((t) => !t.isStop);
  if (pTokens.length < 2) return 0;
  const qContent = queryTokens.filter((t) => !t.isStop);
  if (qContent.length < 2) return 0;

  const qMap = new Map<string, number[]>();
  for (const qt of qContent) {
    const key = qt.term;
    const arr = qMap.get(key) ?? [];
    arr.push(qt.pos);
    qMap.set(key, arr);
    const sing = lightSingular(key);
    if (sing !== key) {
      const sarr = qMap.get(sing) ?? [];
      sarr.push(qt.pos);
      qMap.set(sing, sarr);
    }
  }

  const matchedLists: number[][] = [];
  for (const pt of pTokens) {
    const exact = qMap.get(pt.term) ?? [];
    const sing = pt.term !== lightSingular(pt.term) ? (qMap.get(lightSingular(pt.term)) ?? []) : [];
    const merged = [...new Set([...exact, ...sing])].sort((a, b) => a - b);
    if (merged.length > 0) {
      matchedLists.push(merged);
    }
  }
  const matchedCount = matchedLists.length;
  if (matchedCount < 2) return 0;
  const coverage = matchedCount / pTokens.length;
  if (coverage < 0.5) return 0;

  // Sweep sorted (pos, listIdx) events with a sliding window requiring distinct query positions (O(M log M), exact minimal window)
  const events: Array<{ pos: number; listIdx: number }> = [];
  for (let i = 0; i < matchedLists.length; i++) {
    for (const pos of matchedLists[i]!) {
      events.push({ pos, listIdx: i });
    }
  }
  events.sort((a, b) => a.pos - b.pos || a.listIdx - b.listIdx);

  const counts = new Array<number>(matchedLists.length).fill(0);
  const pickedPos = new Array<number>(matchedLists.length).fill(-1);
  let covered = 0;
  let left = 0;
  let bestSpan = Number.POSITIVE_INFINITY;
  let bestPos: number[] = [];
  for (let right = 0; right < events.length; right++) {
    const ev = events[right]!;
    if (counts[ev.listIdx] === 0) covered++;
    counts[ev.listIdx]!++;
    pickedPos[ev.listIdx] = ev.pos;
    while (covered === matchedLists.length && left <= right) {
      const span = events[right]!.pos - events[left]!.pos;
      const distinctCount = new Set(pickedPos).size;
      if (distinctCount === matchedLists.length && span < bestSpan) {
        bestSpan = span;
        bestPos = [...pickedPos];
      }
      const lEv = events[left]!;
      counts[lEv.listIdx]!--;
      if (counts[lEv.listIdx] === 0) covered--;
      left++;
    }
  }
  if (bestPos.length === 0) return 0;
  const matchedPos = bestPos;
  const span = bestSpan;
  if (span > Math.max(maxWindow, pTokens.length + 2)) return 0;

  let orderedPairs = 0;
  for (let i = 1; i < matchedPos.length; i++) {
    if (matchedPos[i]! > matchedPos[i - 1]!) orderedPairs++;
  }
  const orderBonus = orderedPairs === matchedPos.length - 1 ? 1.25 : 1.0;
  return Number((coverage * orderBonus).toFixed(3));
}
