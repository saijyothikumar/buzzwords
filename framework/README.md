# Buzzwords Framework (`v0.5.0`)

Development package for the self-contained [../plugin/](../plugin/) (Claude Code & Agent Plugins `1.1.0`) and [../plugin-antigravity/](../plugin-antigravity/) (Antigravity IDE) artifacts. No build or `npm install` runs on the user's machine.

## Quick Commands

Run from `framework/` (or with `npm --prefix framework`):

```bash
npm install
npm run typecheck
npm run build
npm test
npm run bundle         # writes ../plugin/bin/buzzwords.mjs
npm run manifests      # writes 7 host JSON files & syncs plugin-antigravity/ from scripts/hosts.definition.mjs
npm run release        # build + test + bundle + manifests
npm run release:check  # byte-exact freshness check for bundle & manifests
npm run check:hosts    # offline schema validation + live dual-host subprocess checks
npm run check:install  # simulated install with spaces, overlay, and zero-plugin-write checks
npm run eval:fixtures  # evaluate tests/fixtures/eval/retrieval-eval.yaml
npm run bench:latency  # 2,000-entry hook latency benchmark
```

## Architecture

| Path | Responsibility |
|---|---|
| `scripts/hosts.definition.mjs` | Single source of truth for generated host manifests (version read from `package.json`). |
| `scripts/generate-manifests.mjs` | Generates `plugin/` manifests, root `.claude-plugin/marketplace.json`, and `plugin-antigravity/` (with synced bundle/config/skill/sources). |
| `scripts/bundle.mjs` | Deterministic single-file ESM bundle (`esbuild`) targeting Node 22 into `plugin/bin/buzzwords.mjs`. |
| `scripts/checks/` | Offline vendored JSON schemas, `validate-hosts.mjs`, and `validate-install.mjs`. |
| `src/hosts/` | Explicit `--host` wire layer (`wire.ts`, `run-hook.ts`, `hook-command.ts`); empty string `""` for no-op, loop guard, atomic once-per-session claim, 30-day marker pruning. |
| `src/config/` | Config loader (walks up ≤4 dirs for `buzzwords.config.yaml`) and runtime path overlay resolution (`findProjectSources`, `withRuntimePaths`, `resolveCliDataDir`). |
| `src/parsers/` | Pluggable parsers (`family-table`, `frontmatter-node`, `structured-data`, `generic-markdown`) with strict closed-list diagnostics and per-kind field extraction. |
| `src/graph/` | Compiler with project overlay layering (`SHADOWED_BY_PROJECT`), §20 split-domain merging, §19.3 bidirectional conflict resolution, cheap metadata fingerprint, and single-file `graph.json`. |
| `src/matcher/` | Evidence-only `minScore`, exact-match gate for `niche`, word-boundary triggers/negative triggers, conditional family-minimum promotion, and optional single-pass `gemini-decision-2` scoring. |
| `src/checklist/` | Adaptive soft/hard token budgets, `compact | standard | rich` rendering (including §3.6 per-kind fields), post-truncation `emittedUids`, and Audit template. |
| `src/eval/` | Unified evaluation runner separating `lexical` vs. `semantic` pass rates, recall, noise, niche leaks, and dormancy accuracy. |
| `src/telemetry/` | Minimal zero-PII bounded JSONL traces trimmed to 50% on overflow. |
| `src/harvester/` | Privacy/leak pre-filter decoupled from generalizability, safe slug/path containment, and `wx` duplicate guard. |
| `src/decision/` | Opt-in Google `gemini-decision-2` REST client with trusted-endpoint guard and finite `[0, 1]` score validation. |

## Manual Verification Required (Cannot Run in Repo)

1. `claude plugin validate ./plugin --strict` (requires `claude` CLI installed locally).
2. Live Claude Code session confirming `UserPromptSubmit` exits `0` and injects checklist context.
3. Live Agent Plugins 1.1 session confirming unrelated prompts pass cleanly and `Stop` continues once.
4. Live confirmation that `plugin/skills/buzzwords/SKILL.md` relative `node ../../bin/buzzwords.mjs` commands resolve from the installed skill directory.
