# Changelog

All notable changes to Buzzwords are documented in this file.

## [0.5.2] - 2027-01-02

### Hardening & Corpus Fix
- **Pack Registry Concurrency & Atomicity:** Added exclusive `.registry.lock` (`flag: "wx"`) with stale-age (`60s`) and dead-PID recovery via `withRegistryLock` across `installPack`, `rollbackPack`, and `removePack`; staged, verified, and compile-validated all expanded meta-pack members before swapping or updating registry files with full rollback on failure; classified `EACCES`/`EPERM` reads of `active.json` as `ACTIVE_JSON_UNREADABLE` instead of `CORRUPT_ACTIVE_JSON`.
- **CLI & Eval Parity:** Extracted `resolveCliConfig` so explicit `--config` still resolves `projectScope` and `packSourcesDirs` and honors `BUZZWORDS_DATA || PLUGIN_DATA || CLAUDE_PLUGIN_DATA` without overriding custom `indexDir`/`stateDir` when unset; extracted `shouldEvalFail` so both `eval` and `probe` exit `1` on failures and `eval --semantic` exits `1` when any case is `notRun`.
- **Hook Session Safety:** Added `hasSessionId` to `parseHookInput` so `Stop` skips emitting or claiming a harvest directive when no session ID is provided (eliminates shared `"unknown"` marker collisions).
- **Lint & CI:** Added `dangerouslySetInnerHTML`, `exec(`/`execSync(`, and `src/packs/{manager,security}.ts` stdout checks to `lint-source.mjs`; added non-blocking `npm audit --audit-level=high` (`ubuntu-latest`/Node 22) to CI.
- **Fixture Diagnostics:** Fixed invalid `kind: diagnostic` in `framework/tests/fixtures/eval/corpus-100/reporting/d175-snapshot-staleness-versus-grain-mismatch.md` to `kind: rule` (`corpus-100` compiles with `0` diagnostics).

## [0.5.1] - 2026-12-26

### Eval, Security, Pack Integrity & Dev Diagnostics
- **M0 Eval & CI:** Made production `bm25f` lexical mode the default for `buzzwords eval`/`probe` (explicit `--legacy` opt-in); separated `candidateRecallAtK` from `selectedRecall`; blocked `requires: "semantic"` cases from passing on lexical hits when semantic evaluation is skipped/disabled; locked `v5-seed-tuning.yaml`, corpus dirs, and effective config hashes in `check-eval-drift.mjs`; wired `check:drift`, `typecheck:tests`, and `lint` into CI.
- **M1 Pack Safety & Layout:** Separated installed packs into sibling `content/` and `meta/` directories and ignored `pack.manifest.json`/`version.lock.json` in `compiler.ts` (eliminates leaked `general:security` node); validated pack IDs, versions, containment, and symlink safety in `removePack`/`rollbackPack`/`verifyInstalledPacks`; added per-version `meta/version.lock.json` snapshots for exact rollback hash restoration and ordered lock-first atomic registry updates; enforced strict content-file hashing, extra-file detection, and missing-lock rejection in `verifyInstalledPacks`; rejected trailing-dot segments and duplicate/case-colliding paths in `schemas/pack.ts`; enforced `--offline`, local `maxBytes`, and `minEngineVersion`; fixed `export-hf-pack.mjs` license handling (`UNSPECIFIED` instead of `MIT`, no silent 110-char truncation) and `outRoot` deletion guards.
- **M1 Hardening & CLI Parity:** Expanded `checkPrivacy` (bearer tokens, PEM headers, credential DB URIs, URL userinfo, Google API keys, private POSIX paths); set `redirect: "error"` on Gemini decision fetch calls; wired `--mode`, `--legacy`, and active pack dir lookup in `expand`; added minimal secret-safe JSONL dev logger (`src/telemetry/dev-log.ts`).
- **M2 Retrieval, Delivery & Compiler:** Indexed short tech tokens (`C#`, `C++`) in `rankers.ts` postings (fixed 1 vs 65+ node cliff); applied shared eligibility to graph promotion and excluded `quoted_meta_ref` from semantic routing; enforced `selection.minScore` in BM25F activation; added `remove`/`delete`/`drop` to meta-reference detection, tightest-window proximity scoring, and consumed-term negation checks; emitted `when`/`then` in `rich` format and filtered `deliveredMinimums` strictly to delivered entries; preserved declaration order for parser overrides and refreshed `cheapFingerprint` on `sourceHash` hits.
- **M3 Bench & Lint:** Repaired `bench-latency.mjs` (isolated tmp config, exit-code check, real 4-process concurrency, true peak RSS, configurable sample count); added `tsconfig.tests.json` (fixed 5 stale test types) and zero-dependency `scripts/checks/lint-source.mjs`.

## [0.5.0] - 2026-12-25

### Precision-First Retrieval (BM25F + Activation Policy)
- Added conservative ordered tokenizer, clause/negation detection, quoted meta-reference guards, and phrase proximity scoring (`src/matcher/tokenize.ts`).
- Added native multi-field **BM25F** (and native field-weighted IDF bake-off option) with `sourceHash`-keyed corpus stats and sparse posting-list candidate gathering (`src/matcher/rankers.ts`, zero new runtime dependencies).
- Added calibrated activation policy (`src/matcher/activation.ts`) separating ranking from injection (`exact`, `alias/signal`, `proximity`, `multi-term`, `domain + independent high-IDF`); promotes family `belongs-to` -> `minimum-of` and `depends-on` targets from qualified anchors without reintroducing abstained entries.
- Added `selection.strategy: "bm25f" | "legacy"` (default `"bm25f"`; `"legacy"` retained for rollback parity) and lower-ranked token-budget backfill in `checklist/formatter.ts`.
- Verified results: `mustAbstain` false activations `6/10 -> 0/10`, `seedHeldout` FP `3/3 -> 0/3`, `seedHeldout` noise `75.7% -> 17.6%`, `seedTuning` noise `72.1% -> 14.3%` (`11/11` recall), and `corpus-100` (`0` compile errors, `0/10` FP).

### Foundation Reliability, Evaluation & Semantic Safety
- Enforced per-hook freshness checking on `UserPromptSubmit` with `size|mtimeMs|ctimeMs|ino` fingerprinting, safe read-only fallback, and bounded `loadedGraphCache` (`compiler.ts`, `hooks/handlers.ts`); added bounded nearest `.buzzwords/project.yaml` walk and no-`dataDir` project isolation (`runtime-paths.ts`).
- Extended `eval/runner.ts` with `passRate: null` for unexecuted semantic buckets, `mustAbstain`, `maxNoise`, `requireDelivered`, `unjudged`, `MRR`, `nDCG`, precision/coverage splits, `perCategory`, and `diffEvalReports()`.
- Added frozen drift guard (`scripts/checks/check-eval-drift.mjs`), 3-way bake-off (`scripts/eval-bakeoff.mjs`), and upgraded `bench-latency.mjs` (`24/100/500/5000` sweep, cold subprocess, concurrent burst, RSS).
- Fixed semantic reranking so low provider probability (`< decision.rejectThreshold`, default `0.35`) truly rejects auto candidates without falling back to lexical injection; replaced graph-order `slice(0, limit)` with `selectSemanticShortlist`.
- Organized and live-verified research docs under `docs/v0.5-research/` (`33/33` repos, `1,311/1,311` locators, `200/200` draft refs, `21/21` URLs).

## [0.4.0] - 2026-12-23

### Foundation Fixes & Config Cleanup
- Centralized `compileWithConfig` across CLI (`build`, `match`, `expand`, `lint`, `eval`, `probe`) and hooks with `--project-root <workspace>` so CLI and hook paths share identical overlay views and `layer` provenance.
- Fixed delivery accounting in `checklist/formatter.ts` so `coveredDomains` and `requiredMinimums` reflect only actually delivered entries; added `candidateUids`, `selectedUids`, `deliveredFullUids`, `deliveredReferenceUids`, `deferredUids`, `deliveredDomains`, and `deliveredMinimums`; allowed first-entry soft overflow without truncating labels into fake delivered items.
- Split `eval` into deterministic offline mode (reporting unexecuted `requires: semantic` cases as `not_run`) and opt-in live `--semantic` mode (`evaluateSuiteSemantic`); fixed `dormancyAccuracy` to cover both expected-dormant and expected-non-dormant cases plus `emittedCoverage` and `missingDependencies`.
- Updated `matcher/pipeline.ts` and `decision/gemini-decision.ts` to rerank over `rerankPoolSize` *before* `maxChecklistItems` truncation, disclose `eligibleCount` vs. `evaluatedCount` beyond `maxRouteCandidates` (default 60), attach `relatedEdges` and promote family minimum definitions on semantic routes, and separate `changedMembership` from `changedOrder`.
- Expanded `buzzwords expand` text output to print all kind-specific fields, provenance, `layer`, signals, facets, and the canonical Markdown body.
- Removed dead `activeChecklistFile` and unused `harness.adapter` config fields; wired `hooks.timeoutMs` into hook stdin reading.

### Project Isolation, Knowledge Model & Antigravity Host
- Added `resolveProjectScope` (`config/runtime-paths.ts`): explicit `--project-root` -> Git working-tree root (supporting linked worktrees via `.git` file) -> local `.buzzwords/project.yaml` marker -> unbound fallback; isolates state/parking/telemetry and overlay indexes under `projects/<projectKey>/` using canonical realpath SHA-256 keys (no ancestor overlay leakage into unrelated non-Git folders); updated `SKILL.md` commands to pass `--project-root`.
- Hardened `toStringArray` (string-only, trimmed, stable case-insensitive dedupe preserving casing) and added `toStatementArray` to preserve commas inside decision branch prose.
- Added `signals` (weaker discovery evidence that never unlocks the `niche` exact-match gate), indexed shared `facets` across all nodes with CLI flags (`--tech`, `--concern`, `--intent`, `--artifact`, `--env`), upgraded `tokenizeText` to preserve `C++`, `C#`, `.NET`, `Node.js`, `RxJS`, `@angular/core`, and `HTTP/2`, and emitted `AMBIGUOUS_REFERENCE` instead of silently picking the first cross-domain match.
- Added `--host antigravity` wire support (`SessionStart`, `PreInvocation` debounced to `invocationNum === 0`, `Stop`, camelCase protojson stdin, strict `injectSteps` output) and generated sibling `plugin-antigravity/` (with relative `node bin/buzzwords.mjs` commands) alongside `plugin/`.

### Seed Corpus & Eval Suites
- Staged 24 reviewed entries in `framework/tests/fixtures/eval/seed-corpus/` (`frontend` 5, `api` 5, `database` 5, `security` 4, `reporting` 5) with dev (`seed-dev.yaml`), held-out (`seed-heldout.yaml`), and `scripts/eval-seed.mjs` (0 lint errors/warnings; shipped `plugin/sources/` stays clean).
- Refined `STOP_WORDS` after testing the 24-entry corpus to drop noisy prompt filler verbs (`fix`, `change`, `add`, `show`, etc.), keeping 100% recall across dev and held-out suites.

## [0.3.0] - 2026-12-22

### Packaging & Dual-Host Architecture
- Created self-contained top-level `plugin/` folder (no `package.json`, `node_modules`, `src/`, `tests/`, or `dist/`), bundled into a single deterministic ESM file `plugin/bin/buzzwords.mjs` via exact-pinned `esbuild`.
- Added single-source manifest generation (`framework/scripts/hosts.definition.mjs` reading version from `framework/package.json`) producing all 5 host files for **Agent Plugins 1.1.0** and **Claude Code** (including root `.claude-plugin/marketplace.json`).
- Replaced auto-detecting `adapters/harness.ts` and legacy `hook <Event>` path with explicit `--host` wire layer (`src/hosts/{wire,run-hook,hook-command}.ts`): emits `""` on no-op/errors (never `{}`), enforces `Stop` continuation loop guard, atomically claims once-per-session harvest directives, and prunes markers >30 days on `SessionStart`.
- Added project knowledge overlay (`.buzzwords/sources/`, stopping at `.git`) layered over shipped `plugin/sources/` with `SHADOWED_BY_PROJECT` diagnostics and unchanged un-overlayed `sourceHash`.
- Isolated all runtime writes to `PLUGIN_DATA` / `CLAUDE_PLUGIN_DATA` (hooks) or `BUZZWORDS_DATA` / per-user state dir (bundled CLI), proving zero writes inside installed plugin folders.
- Vendored 5 offline JSON schemas and added `check:hosts` (`validate-hosts.mjs`), `check:install` (`validate-install.mjs`), and `release:check` to GitHub Actions CI.
- Added root `.gitattributes` enforcing LF endings on generated `plugin/**` and `.claude-plugin/**` files; moved runtime deps to exact-pinned `devDependencies`.

### Compiler, Retrieval & Performance
- Added unified `eval` runner (`buzzwords eval`), `tests/conformance/` spec tests (6/6 passing), `schema.yaml` parity test, and 2,000-entry latency benchmark (`scripts/bench-latency.mjs`).
- Added strict closed-list diagnostics (`INVALID_TYPE`, `INVALID_KIND`, `INVALID_PRIORITY`, `INVALID_APPLICABILITY`), `deprecated: true` mapping, exact `domain.yaml|yml|json` basename detection, explicit `type:` parser precedence, §3.6 per-kind fields (indexed & rich-rendered, `unless` in rule summaries), §19.3 bidirectional `kind: decision` conflict resolution, §20 split-domain merging, and `buzzwords lint`.
- Tightened retrieval: evidence-only `minScore`, removed domain-name node tokens & child facet copying, exact-match gate for `niche` entries, word-boundary triggers/negative triggers, hyphen-aware min-length-3 tokens + expanded `STOP_WORDS`, conditional family-minimum promotion, removed noisy `Missing/uncovered terms` from injected text, enforced `hardMaxTokens >= maxInjectedTokens`, and computed `emittedUids` after final truncation.
  - Curated eval gauges: lexical **`17/17 (100%)`**, noise **`8.7%`**, niche leaks **`0`**, dormancy **`3/3 (100%)`**.
- Cut `UserPromptSubmit` latency (2,000 entries) from `p50 1,306.89 ms` → **`60.20 ms`** by loading prebuilt `graph.json` directly on prompt submission; dropped unused `meta.json` and `active-checklist.json`; trimmed telemetry logs to 50% on overflow; fixed `parseArgs` boolean flag handling (`match --json add button`).

## [0.2.0] - 2026-12-22

### Security & Reliability
- Hardened harvester candidate identifiers (`SafeIdentifierSchema`: blocks path traversal, separators, dots/spaces, and Windows reserved device names), added realpath/symlink containment checks, and stopped silent duplicate overwrites (`${domain}--${slug}.yaml` with `wx` flag unless `allowUpdate: true`).
- Decoupled privacy/secret screening (`checkPrivacy`) from `generalizabilityCheck` and expanded scanning across all candidate fields (`aliases`, `tags`, `sourceUrl`, `family`, `evidenceSessionId`).
- Added trusted-endpoint guard (`generativelanguage.googleapis.com` HTTPS or loopback) and strict finite `[0, 1]` probability validation for `gemini-decision-2` `noul` responses.
- Fixed prototype/inherited-property lookup crashes (`constructor`, `toString`, `__proto__`) in `matcher.ts` via `Object.hasOwn`.
- Fixed uniform `parking/` isolation and `INVALID_STATUS` diagnostics across all 4 parsers.
- Added `ENGINE_VERSION` and sorted parser `overrides` to graph cache fingerprint, atomic temp+rename index writes, schema validation before publish, corrupt `graph.json` recovery, and freshness checks in `hooks/handlers.ts` and `cli.ts`.
- Scoped `active-checklist.json` by `${projectDir}::${sessionId}` (capped at 20 sessions), storing emitted UIDs and clearing on dormant.
- Fixed advisory `hook` error exit code (`0` emitting `{}`), stdin `timeoutMs` handling, and `probe` `includeDomains` forwarding.

### Features
- **Minimal zero-PII traces:** Local bounded (2 MB) JSONL trace log with hashed `sessionId`, `traceId`, `graphRevision`, `strategy`, explicit empty/degraded outcome codes, sanitized 4-tuple ranking tuples, and semantic latency/token metrics. Added `buzzwords trace` and `buzzwords feedback`.
- **Single-pass batched `gemini-decision-2` scoring:** Replaced blind domain-dumping fallback with `scoreEntriesWithDecisionDetailed` (`<=60` eligible entries per request) and recomputed `coveredDomains`/`requiredMinimums`.
- **Adaptive context budgets & progressive disclosure:** Expanded schema ceilings (`maxChecklistItems <= 200`, `maxInjectedTokens <= 30000`), added `softOverflowPct`, `hardMaxTokens`, `detailLevel` (`compact | standard | rich`), coherent unit boundaries, and `buzzwords expand <uid|id|slug>`.
- **Retrieval & parser improvements:** Required direct node evidence for domain-trigger boosts, turned negative triggers into soft relevance gates for cross-domain queries, promoted required family minimums, surfaced actionable graph edges (`depends-on`, `conflicts`, `supersedes`, `distinct-from`), expanded `STOP_WORDS`, stripped fenced code blocks in Markdown parsers, and added `DUPLICATE_TABLE_ID` / `INVALID_SOURCE_PROVENANCE` diagnostics.
- **Packaging & CI:** Removed no-op `PreToolUse`/`PostToolUse` defaults from `hooks.json`, added overlapping-path and contradictory-filter config validation, aligned `engines.node` to `>=22.12.0` (matching `vitest@5.1.2`), added MIT `LICENSE`, and added GitHub Actions CI (`ubuntu-latest` + `windows-latest`, Node 22 & 24).

## [0.1.0] - 2026-12-22

- Initial release of Buzzwords TypeScript engine, heterogeneous parser pipeline, Agent Plugins `1.1.0` manifests, and normalized Foundation Spec (`v1.1`).
