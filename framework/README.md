# Buzzwords Engine (`v0.2.0`)

Self-contained TypeScript / Node.js engine built on **Agent Plugins 1.1**. Everything stays inside `framework/` so agents never confuse engine code with future domain content in `../sources/`.

## Quick Commands

Run from `framework/` (or with `npm --prefix framework`):

```bash
npm install
npm run build
npm test
node dist/cli.js doctor
node dist/cli.js build
node dist/cli.js match "add button press animation"
node dist/cli.js expand motion:BT-02
node dist/cli.js probe tests/probes/sample-probes.yaml
node dist/cli.js audit BT-01
node dist/cli.js trace --limit 20
node dist/cli.js feedback --trace <traceId> --uid motion:BT-02 --verdict applied
node dist/cli.js harvest candidate.yaml
```

## Architecture

| Path | Responsibility |
|---|---|
| `plugin.json` / `hooks.json` | Agent Plugins `1.1.0` manifest and active lifecycle hook declarations (`SessionStart`, `UserPromptSubmit`, `Stop`). |
| `buzzwords.config.yaml` | Single centralized settings file (`configVersion: 1`). |
| `src/schemas/` | Zod schemas for config, normalized graph nodes/edges, hooks, harvest candidates, and routing probes. |
| `src/parsers/` | Pluggable heterogeneous parsers (`family-table`, `frontmatter-node`, `structured-data`, `generic-markdown` fallback). |
| `src/graph/` | Compiler building `../index/graph.json` + `meta.json` with SHA-256 skip-when-fresh caching, typed edges, inverted index, and diagnostics. |
| `src/matcher/` | Deterministic dormancy gating, negative triggers, inverted-index scoring, and `parked` isolation. |
| `src/checklist/` | Budgeted (`maxChecklistItems` + `maxInjectedTokens`) Select micro-checklist, Covered-vs-Missing line, and Audit skeleton. |
| `src/adapters/` | Swappable harness wire translator (`agent-plugins-1.1` flat `additional_context` vs. `claude-code` `hookSpecificOutput.additionalContext`). |
| `src/harvester/` | Situational-leak pre-filter, `parking/` staging queue, and configurable reviewer-agent / approval-mode directives. |
| `src/telemetry/` | Best-effort local JSONL hit/miss logger for quarterly pruning. |
| `src/decision/` | Optional System 1 client for Google `gemini-decision-2` (`v1beta/decisions`, native `fetch`, fail-open). |

## Settings Reference

All settings live in `framework/buzzwords.config.yaml`:

| Section | Key Controls | Notes |
|---|---|---|
| `paths` | `sourcesDir`, `indexDir`, `stateDir` | Relative to `framework/`. Missing `sourcesDir` compiles an empty graph safely. |
| `harness` | `adapter` | `auto` detects Claude Code (`hookSpecificOutput.additionalContext`) vs. Agent Plugins 1.1 flat `additional_context`. |
| `hooks` | `mode`, `timeoutMs`, `enabledEvents` | Keep `advisory` for fail-open prompting; switch to `strict` only when enforcing hard gates. |
| `selection` | `maxChecklistItems` (up to `200`), `maxInjectedTokens` (up to `30000`, estimated via `chars/4`), `softOverflowPct`, `hardMaxTokens`, `detailLevel` (`compact \| standard \| rich`), `minScore`, `includeDomains`, `excludeDomains`, `includeExperimental` | Soft-budgeted coherent units with optional overflow and progressive disclosure via `buzzwords expand`. |
| `parsers` | `overrides` | Map file globs to `family-table`, `frontmatter-node`, `structured-data`, or `generic-markdown`. |
| `review` | `autoTriggerHarvester`, `autoTriggerReviewerAgent`, `approvalMode`, `generalizabilityCheck`, `maxCandidatesPerSession` | Controls end-of-session harvesting, optional reviewer subagent directive, and `mandatory \| optional \| off` approval. |
| `telemetry` | `enabled`, `logMisses` | Writes bounded, zero-PII `.state/telemetry.jsonl` (hashed `sessionId`, no prompts/paths/definitions). |
| `decision` | `enabled` (default `false`), `model` (`gemini-decision-2`), `apiKeyEnvVar` (`GEMINI_API_KEY`), `confidenceThreshold`, `timeoutMs`, `useFor` | Opt-in System 1 tier using single-pass batched entry scoring (`<=60` entries), re-ranking, and post-privacy-check generalizability. Fails open to Tier 0 deterministic on error/timeout. |

## Upgrading Agent Plugins or Adding a Parser

- **New hook protocol version (e.g., Agent Plugins 1.2/2.0):** Update `$schema` in `plugin.json`/`hooks.json` and extend `src/adapters/harness.ts` — the rest of the engine stays unchanged.
- **New source format:** Implement `FormatParser` in `src/parsers/`, register it in `src/parsers/registry.ts`, and add a fixture + unit test in `tests/`.
