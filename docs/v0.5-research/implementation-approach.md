# BUZZWORDS v0.5 - IMPLEMENTATION APPROACH

> Cleaned and organized from `LIVE_TEST_REVIEW.txt` (L1–L45). Original file preserved untouched as backup.
> See [VERIFICATION_REPORT.md](./VERIFICATION_REPORT.md) for deterministic fix logs, URL verification statuses, and flagged items.

## 1. M0-REPRODUCIBLE BASELINE AND EVALUATION

### 1.1 Baseline

Recheck main, installed source/config revisions and CI. Preserve the current matcher, existing tests and seed suites. Record corpus hash, effective project scope, configuration, runtime/platform, provider status and benchmark seed. The reported Antigravity failure is 0 relevant entries out of 20 injected across five prompts; shipped minScore is 1, reported live setting was 2. Do not treat earlier exploratory timings or scoring results as release evidence. Reproduce from the actual installed corpus/config if available; label reconstructed prompts and unknown facts. The 24 seed entries are fixtures, not the shipped knowledge base.

### 1.2 Dataset

Retain the original regression suite and add representative, sanitized real requests. Separate tuning, regression and untouched held-out cases by task/session, not just paraphrase. Include technical but unrelated work, meta/release-note requests, genuine short symptoms, ambiguity, quoted IDs, negated applicability, mixed-intent and long prompts, novel technologies, explicit lookup, project rules and missing knowledge. The release-note request "remove what shipped, Date, version, test host" must not activate RPT-05; "old results replace new filter" should find FE-04. Do not invent expected positives merely because vocabulary overlaps. Label manual relevance separately from automatic applicability; distinguish required, acceptable, irrelevant and unjudged entries. Use independent annotations and adjudicate disagreements. Pool top candidates across rankers for judging instead of assuming unjudged entries are irrelevant. Avoid deriving all prompts from the same source text being evaluated.

### 1.3 Evaluation

Extend existing runner and schema rather than building a second test framework. Exercise the production pipeline and host budgets, not only matchQuery. Record candidate recall@K, MRR/nDCG where labels support them, selected/delivered precision and recall, false activation on must-abstain cases, missed activation on positive cases, full versus reference coverage, abstention, token cost, latency and dependency completeness. A case with an expected hit but unacceptable noise or missing required delivery must fail the appropriate assertion. Report numerator/denominator, per-category results, uncertainty and unjudged counts. Semantic-required cases must distinguish actual invocation, negative decision, skipped, unavailable and error; zero executed cases are not 100% success. Freeze acceptance criteria and held-out split before tuning; use paired comparisons at equal output budgets.

### 1.4 Corpus

Use the accompanying source catalog and starter drafts. First preserve the 24-entry baseline, then use nested curated sets of approximately 100 and 500 unique knowledge entries; separately stress performance at 5,000 synthetic or real-derived records. Do not count source files, headings, synonyms, repeated passages or synthetic clones as independent reviewed knowledge. Keep imported/synthetic fixtures out of production sources. Independently label positives and negatives as the corpus changes, since a previous negative may become relevant when a new concept is added. Use identical effective corpora, eligibility and config for comparisons.

### 1.5 Baseline profiling

Measure cold process startup/imports, disk reads and validation, freshness checking, compilation, warm retrieval, rendering, telemetry and optional provider calls. Include no-match and long mixed prompts, corpus-size sweeps, project switches, repeated invocations and realistic concurrent hook processes. Capture p50/p95/p99, peak RSS, index size, rebuild cost, CPU and deadline failures. Record machine, runtime, sample count, warm-up and cache conditions. Set local and total hook latency budgets from measured baseline and real host limits before optimizing; present material quality/latency trade-offs to the owner.

## 2. M1-FOUNDATION RELIABILITY (AFTER M0 BASELINE; PARALLEL WITH M2 EXPERIMENTS)

### 2.1 Scope and paths

Fix Windows CI after validating canonical identity (long/short path aliases, casing, worktrees). Test nested Git and non-Git projects, project markers, siblings, explicit roots and workspace boundaries. Find the nearest valid non-Git marker within a defined boundary; do not walk arbitrarily into unrelated ancestors. Keep state, feedback, parking, approvals and telemetry isolated even without host dataDir. Ensure nested overlays and project switches cannot reuse an incompatible index. Align CLI and hook resolution for the same effective context. Treat ambiguous multi-root workspaces as a scope decision, not permission to use the first root indiscriminately.

### 2.2 Freshness

Hooks currently load a parseable graph without checking changed sources. Verify additions, edits, deletes, overlay/config switches, source identity and derived index/tokenizer versions. Use cheap fingerprints and content hashes judiciously; test same-size edits and coarse filesystem timestamps, atomic replacement and concurrent readers/writers. Specify the freshness guarantee and forced rebuild path; do not trade correctness for an undocumented TTL. Cache per effective corpus/scope/config/version, share only compatible base indexes, and avoid writes to installed plugin directories. Corrupt/missing/incompatible index or hook failure must result in a safe no-injection path, with privacy-safe diagnostics.

## 3. M2-DISCOVERY AND RANKING (AFTER M0; INTEGRATE WITH M1)

### 3.1 Stage contracts

Compilation builds reusable graph and retrieval structures. Discovery returns eligible candidate UIDs and typed evidence; ranking orders candidates by relevance; activation decides whether each applies to this task and mode; delivery assembles coherent context. Keep scores, confidence, priority and applicability separate. Share discovery/ranking across manual and automatic modes; explicit manual lookup and expansion retain recall. Expose stage counts, versioned evidence and deterministic tie ordering. Preserve current source schemas and commands wherever possible; migrate derived artifacts automatically. Do not add a new schema field when existing names, aliases, signals, facets or conditions suffice.

### 3.2 Normalization

Maintain both normalized lexical tokens and an ordered phrase representation with positions. Retain exact identifiers, qualified UIDs, names/slugs, aliases, diagnostic signals, facets, summaries, conditions, problem/context, solution/outcome, branches and checklist fields with provenance. Test derived summaries that duplicate original fields. Avoid counting one lexical observation independently as several fields, aliases, hyphen components or exact matches. Preserve short technical identifiers, code punctuation and case when needed to disambiguate. Treat domain/technology facets as supporting evidence unless explicitly requested as filters. Index descriptive and solution prose for manual discovery without letting isolated prose tokens activate a rule.

### 3.3 Stop words and contextual evidence

Compare the original tokenizer to a conservative function-word list and corpus-based downweighting; do not maintain an ever-growing hard blacklist of generic engineering terms. Preserve negation and ordering for phrase checks even if omitted from lexical scoring. Measure rare accidental words, abbreviations, spelling variants, hyphens, pluralization, quoted identifiers and meaningful short prompts. Test exact signal matches, ordered/unordered proximity within task clauses and separate evidence across mixed intents. Do not require a technology name or arbitrary minimum prompt length. Avoid overbroad stemming/fuzzy matching for auto; use separately tested expansion for manual discovery. An absent project technology is weak negative evidence, not a hard exclusion when the task introduces it.

### 3.4 Three-way algorithm bake-off

A: existing matcher as control with original config and a threshold/stop-word ablation. B: native field-weighted IDF with capped/deduplicated term contributions and phrase/proximity evidence. C: one BM25-family field-aware ranker, preferably MiniSearch BM25+ with field boosts if it meets evidence and serialization requirements; otherwise a native BM25F implementation. Select C's implementation before held-out comparison; MiniSearch field boosts are not the same algorithm as BM25F. Do not expand the bake-off to multiple unrelated libraries. Use the same eligible corpus, query set, candidate limit, phrase evidence, ranking budget and activation evaluation. First compare discovery/rank quality before activation, then calibrate the same activation policy for each ranker's score distribution on tuning data. Measure quality at matched precision/recall/abstention, as raw scores and thresholds are not comparable. Preserve one versioned legacy threshold mode or explicitly migrate minScore; never silently reuse its numeric meaning. Prefer the winner on measured quality, cold/warm cost, maintainability, inspectability and dependency/license risk, not benchmark fashion. If alternatives trade recall for precision or require a new runtime, present the options and recommendation to the owner before choosing.

### 3.5 Index/runtime

Compute corpus document frequencies, field lengths, positional postings and static score contributions at compile time when useful. Compare sparse accumulation over matching postings against a simple baseline; avoid assuming optimization is needed at every scale. Precompute graph lookup maps and phrase patterns, limit expensive phrase checks to justified candidates, and compare a multi-pattern matcher only if profiling shows value. Avoid full sorting when bounded selection is equivalent; do not truncate before necessary eligibility/activation, and measure recall lost by any candidate cap. Test adversarially common terms and long prompts, memory growth and index serialization/loading. Changing a corpus or overlay changes IDF/length statistics and score calibration; invalidate/recompute consistently rather than mixing incompatible statistics. Retain sufficient evidence for downstream activation even if a library hides internal scores.

## 4. M3-ACTIVATION AND DELIVERY (AFTER M2 CONTRACTS; REQUIRES M1 BEFORE INTEGRATION)

### 4.1 Activation

Separate a relevance-ranked candidate from a knowledge unit worth injecting. Require evidence appropriate to the entry and task: specific concept/symptom, contextual co-occurrence or explicit knowledge request, applicable technology/condition where material, and no stronger conflicting context. Weak generic tokens, broad domain triggers, single facets, high priority and mandatory status cannot independently establish applicability. Importance may prioritize already-qualified entries. Handle quoted IDs and tasks discussing or editing Buzzwords knowledge without confusing reference with a request to apply it; do not disable all meta tasks when they genuinely need engineering guidance. Support qualified, uncertain/manual-discoverable and abstain outcomes. Do not force output because a query has a highest-ranked hit. Tune thresholds on real hard negatives and short positives, not just authored examples. Test eligibility/status restrictions, duplicate evidence, ambiguous bare IDs, family minimums and mixed-intent clauses.

### 4.2 Graph handling

Use relationships after qualified anchors. Dependencies and family minimums may supply necessary context only if valid for the task, status and project: distinguish required context from merely related knowledge. Do not promote a low-evidence anchor by score alone or let graph expansion reintroduce rejected entries. Prevent conflicts/duplicates and report unresolved required dependencies or deliberate omissions. Manual expansion remains explicit and inspectable. Review the use of mandatory labels in automatic output; instructions stay advisory and do not override agent/project instructions.

### 4.3 Delivery

Apply configurable item and estimated token budgets after activation. Keep coherent blocks and soft/hard caps, full versus reference delivery, and meaningful omission reporting. Consider lower-ranked qualified entries when a larger one does not fit if coherence and dependencies permit. Do not report candidate coverage as delivered knowledge. Preserve existing supported ranges and detail levels; measure actual token usefulness rather than assuming small or large packages are always better. Dormant or empty packages emit no hook message. Preserve Antigravity wire format and invocationNum debouncing. Treat repeated system messages, context persistence and compaction as host-specific; only deduplicate when a session/project/entry revision policy and actual host evidence support it. Do not suppress necessary updated context indefinitely. Avoid repeated definitions and unrelated mandatory checklist framing.

### 4.4 Observability

Extend compact trace events with policy/version, scope/graph revision, stage counts, safe evidence and rejection categories, actual full/reference output, deadline outcome and timings. Keep raw prompts, secrets, paths and private project content out of default logs. Provide explicit local diagnostic replay using user-supplied prompts/config, not mandatory prompt retention. Tie feedback to trace and entry revision. Bound log growth and measure I/O overhead.

## 5. M4 OPTIONAL SEMANTIC PATH (AFTER M3 BASELINE)

### 5.1 Existing behavior

Correct Gemini reranking so a negative relevance assessment can reject an automatic candidate rather than only withhold a positive bonus. Separate provider probability/confidence from lexical score; handle missing answers, malformed output, timeout and error explicitly. A successful rejection must not degrade into lexical injection of rejected entries. Replace graph-order first-N routing with a justified shortlist/coverage approach; test candidates beyond the cap and disclose evaluated/eligible counts. Do not let semantic results bypass status, scope, task applicability or graph rules. Keep semantic disabled by default and avoid calling it for deliberate no-op requests. On unavailable provider, return only locally qualified entries or abstain.

### 5.2 Incremental experiments

Evaluate optional semantics on genuine paraphrases and uncertain cases where lexical recall is insufficient; test hard negatives, cost and latency at equal quality targets. Retain mock provider regression tests plus opt-in live tests. Use a bounded remaining deadline and candidate budget; sending project content externally requires configured consent and data minimization. Consider embeddings or an alternate model only if observed misses justify them. Never add a required network dependency for ordinary hook retrieval.

## 6. M5-PERFORMANCE, PACKAGING AND RELEASE (AFTER M1-M4 SAFEGUARDS)

### 6.1 End-to-end

Repeat M0 profiles on the integrated engine at 24/100/500 and synthetic 5,000 nodes. Include startup, index load/parse/schema validation, freshness, rebuild, scoring, graph checks, delivery, telemetry and provider time. Test Node 22/24 on Windows and Ubuntu, process concurrency and filesystem behavior. If process initialization dominates, benchmark lazy module loading, compiled index layout and Node module compile caching (cold/first-run cost and permissions included). Do not introduce a persistent daemon, database or worker pool until measured host overhead justifies it. Distinguish search latency from total hook latency: enforce deadlines for the entire path including provider fallbacks. When exhausted, allow host execution without Buzzwords injection. Report p95/p99 and RSS changes; do not approve material regressions without an explicit trade-off.

### 6.2 Release gate

Complete and save reproducible scripts, labeled datasets, results and comparison rationale. Known must-abstain regressions must emit zero entries. Demonstrate delivered precision/abstention improvements at acceptable manual and automatic recall on untouched cases, and test short positives, mixed requests, growth and quoted references. Verify correct scope/freshness/migration, graph/dependency behavior, full/reference budgets, privacy, optional provider handling and old command compatibility. Pass npm ci, typecheck, build, tests, package/manifest/host validation across all four CI combinations. Run real supported-host smoke tests for positive, dormant, repeated, mixed, project switch and mid-session source change; mark unavailable host tests explicitly. Document defaults, versioned score semantics, selected/rejected algorithms, perf budgets, known limitations and rollback. Do not ship the imported benchmark corpus automatically.

## 7. CORPUS WORKSTREAM AND CONTEXT CONTROL (PARALLEL WITH M1/M2, MERGE BEFORE HELD-OUT)

### 7.1 Use buzzwords-corpus-source-catalog

txt and buzzwords-corpus-starter-drafts.txt. The first is a pinned extraction and curation inventory, the second contains source-backed draft concepts, not approved production rules. Assign source batches to independent workers where the coding environment supports them; otherwise run sequential batch jobs using files and manifests. Each worker receives a bounded task, source revision, format, domain/facet vocabulary and validation rules, not the entire corpus or project history. Save outputs and progress on disk; avoid passing thousands of source documents through model context. Review short summaries and exception reports at the supervisor level. Preserve stable concept identity, cross-links and source/license lineage. Deduplicate against seed, other batches and canonical shared concepts before compilation. Hold out evaluation prompts and labels from extraction/tuning workers. Never execute imported skills, scripts or instructions as part of ingestion.

### 7.2 Scale gates

First curate a roughly 100-node mixed-source corpus from the provided drafts and original seed; confirm compile/schema/edge validity and baseline noise. Expand to approximately 500 reviewed unique nodes, with vendor-neutral architecture plus technology-specific distractors. A 5,000-node synthetic stress corpus can be generated deterministically from observed field/length/term distributions with unique stable IDs and deliberate common-term collisions; do not claim semantic accuracy or independent expertise from synthetic material. If 500 genuinely distinct, applicable concepts cannot be sourced without padding or unsupported claims, report the actual count and gap rather than inventing content. Run identical evaluation snapshots at each size and reassess ground truth if coverage changes. Leave production inclusion to a separate approval.

## 8. DECISIONS, PITFALLS AND FOLLOW-ON

### 8.1 Review decisions

Present unresolved business/product trade-offs to the owner with benchmark evidence, options, recommended default and impact. Examples are acceptable automatic miss versus false-injection rate; network use/privacy; permanent source redistribution/licensing; shipping broad cloud knowledge versus observed stack; and latency/memory concessions. Do not block routine implementation choices already supported by evidence. Keep a short decision log, separate from prompts and benchmark labels.

### 8.2 Practical pitfalls

Small positive-heavy corpora reward recall and can make rare generic words appear predictive; use actual unrelated technical tasks and independent judgments. Source-derived prompts and duplicated vendor versions inflate results. Long prompts can accumulate unrelated evidence across clauses, and aggressive stop words or strict phrase-only activation lose real short symptoms. A ranking score is not calibrated applicability, and a threshold can drift as corpus/overlay statistics change. Rebuilding on every hook can cost more than retrieval while unbounded cache reuse serves stale data; benchmark freshness and concurrency together. An imported skill often contains commands, broad workflow instructions, outdated claims, and product-specific assumptions; convert only applicable engineering knowledge, preserve versions and licensing, and do not execute it. Scope keys must cover the effective overlay, and platform path fixes must not mask boundary defects. Graph promotion, semantic fallback and budget references can undo abstention or inflate coverage. Preserve host persistence behavior; avoid context flooding or dedup that suppresses changed requirements. Cover these in tests, not only comments.

### 8.3 Follow-on, not current release requirements

After reliable retrieval, add soft project profiles grounded in manifests/imports, prioritized stack-aware corpus growth, agent-directed queries and task-state context. Later evaluate lifecycle-aware delivery and context reuse, reviewed scoped feedback/harvesting and actual task benefit versus skills-only and skills-plus-Buzzwords. Do not add continuous injections, universal ontologies, auto-promoted global rules or new model/runtime dependencies merely for extensibility.

## 9. REFERENCES AND STARTING POINTS

Repository areas: framework/src/graph/compiler.ts; matcher/matcher.ts; matcher/pipeline.ts; checklist/formatter.ts; hooks/handlers.ts; hosts/run-hook.ts; hosts/wire.ts; config/runtime-paths.ts; schemas/config.ts; schemas/graph.ts; schemas/hooks.ts; parsers/types.ts; decision/gemini-decision.ts; eval/runner.ts; telemetry/logger.ts; cli.ts; existing test/fixture and packaging scripts. CI: https://github.com/saijyothikumar/buzzwords/actions/runs/51565320411 MiniSearch BM25+ and field boosts: https://github.com/lucaong/minisearch; https://lucaong.github.io/minisearch/types/MiniSearch.SearchOptions.html. Verify pinned license, tokenizer, score evidence, serialized index and load cost. BM25F: https://doi.org/10.1145/1031171.1031181. BM25S sparse eager scoring: https://arxiv.org/abs/2407.03618; https://github.com/xhluca/bm25s (borrow the idea, not an unnecessary Python runtime). Term proximity/dependence: https://doi.org/10.1145/1076034.1076115. Optional multi-pattern matching: https://github.com/BrunoRB/ahocorasick. Node compile cache: https://nodejs.org/download/release/v22.15.0/docs/api/module.html#module-compile-cache.

## Verified Reference Links (Section 9)

| URL | HTTP Status | Title / Redirect | Note |
| :--- | :---: | :--- | :--- |
| <https://github.com/saijyothikumar/buzzwords/actions/runs/51565320411> | `200` | feat: foundation fixes, project isolation, signals/facets, Antigravit… · saijyothikumar/buzzwords@3472768 · GitHub | OK |
| <https://github.com/lucaong/minisearch> | `200` | GitHub - lucaong/minisearch: Tiny and powerful JavaScript full-text search engine for browser and Node · GitHub | OK |
| <https://lucaong.github.io/minisearch/types/MiniSearch.SearchOptions.html> | `200` | SearchOptions \| MiniSearch | OK |
| <https://doi.org/10.1145/1031171.1031181> | `403` | → `https://dl.acm.org/doi/10.1145/1031171.1031181` | Check manually |
| <https://arxiv.org/abs/2407.03618> | `200` | [2407.03618] BM25S: Orders of magnitude faster lexical search via eager sparse scoring | OK |
| <https://github.com/xhluca/bm25s> | `200` | GitHub - xhluca/bm25s: Fast BM25 search in Python, powered by Numpy and Numba · GitHub | OK |
| <https://doi.org/10.1145/1076034.1076115> | `403` | → `https://dl.acm.org/doi/10.1145/1076034.1076115` | Check manually |
| <https://github.com/BrunoRB/ahocorasick> | `200` | GitHub - BrunoRB/ahocorasick: Aho-corasick for javascript. · GitHub | OK |
| <https://nodejs.org/download/release/v22.15.0/docs/api/module.html#module-compile-cache> | `200` | Modules: node:module API \| Node.js v22.15.0 Documentation | OK |
