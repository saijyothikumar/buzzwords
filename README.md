# Buzzwords

![version](https://img.shields.io/badge/version-v0.2.0-blue)
![spec](https://img.shields.io/badge/spec-v1.1-lightgrey)
![agent-plugins](https://img.shields.io/badge/Agent_Plugins-1.1.0-brightgreen)
![node](https://img.shields.io/badge/node-%3E%3D22.12-339933)

Portable engineering buzzword engine and specification for AI coding agents — cherry-picking concise, budgeted micro-checklists from categorized knowledge instead of bloated prompt skills.

> [!NOTE]
> Version `v0.2.0` ships the **framework and normalized specification only**. The future `sources/` content layer is intentionally empty until domains are ingested.

## Key Features

- **Agent Plugins `1.1.0` foundation:** Portable `plugin.json`, `hooks.json` (registers active `SessionStart`, `UserPromptSubmit`, `Stop` hooks by default; no-op `PreToolUse`/`PostToolUse` omitted until needed), and swappable harness wire adapter (`agent-plugins-1.1` flat `additional_context` vs. `claude-code` `hookSpecificOutput.additionalContext`). Other host adapters remain experimental until tested live.
- **Heterogeneous source compiler:** Pluggable parsers (`family-table`, `frontmatter-node`, `structured-data`, `generic-markdown` fallback) compile diverse formats into a single versioned `index/graph.json` with SHA-256 skip-when-fresh caching, typed edges, inverted index, and diagnostics.
- **Budgeted micro-checklists & gap reporting:** Deterministic matcher applies domain dormancy, negative triggers, `parked` isolation, `maxChecklistItems`, and `maxInjectedTokens` caps, outputting a Select checklist alongside Covered vs. Missing terms.
- **Configurable session harvesting:** Deterministic secret/path leak pre-filter, `parking/` staging queue, optional auto-triggered reviewer agent directive, and `mandatory | optional | off` human approval gates.
- **Optional System 1 assist (`gemini-decision-2`):** Opt-in (`decision.enabled: false` by default) single-pass batched entry scoring, candidate re-ranking, and post-privacy-check generalizability screening using Google's Decisions API (`v1beta/decisions`) with fail-open fallback to Tier 0 deterministic matching.
- **Minimal zero-PII traces:** Local bounded JSONL trace log (`buzzwords trace`, `buzzwords feedback`) with hashed session IDs, graph revision, outcome codes, sanitized ranking tuples, and semantic latency/token metrics — no prompts, paths, or definitions stored.

## Prerequisites

- **Node.js** `>= 22.12.0` (matches `vitest@5.1.2`; tested on `v24.21.0`) and `npm`
- **Optional:** `GEMINI_API_KEY` environment variable (only needed if `decision.enabled: true`)

## Installation

```bash
npm --prefix framework install
npm --prefix framework run build
npm --prefix framework test
```

## Quick Start

```bash
# Inspect config, detected harness adapter, index state, and GEMINI_API_KEY presence
node framework/dist/cli.js doctor

# Compile sources/ into index/graph.json (safe no-op empty graph if sources/ is absent)
node framework/dist/cli.js build

# Dry-run selection and micro-checklist formatting (uses the same pipeline as UserPromptSubmit)
node framework/dist/cli.js match "add snappy button press animation"

# Expand a single concept with full metadata and typed graph edges (progressive disclosure)
node framework/dist/cli.js expand motion:BT-02

# Print the canonical Audit output template (skeleton only, not automated code auditing)
node framework/dist/cli.js audit BT-01

# Inspect minimal zero-PII traces or record lightweight agent feedback
node framework/dist/cli.js trace --limit 20
node framework/dist/cli.js feedback --trace <traceId> --uid motion:BT-02 --verdict applied

# Run declarative routing probes (pass --config pointing at fixtures when sources/ is empty)
node framework/dist/cli.js probe framework/tests/probes/sample-probes.yaml
```

## Configuration & Environment Variables

All engine settings live in one validated file: [framework/buzzwords.config.yaml](framework/buzzwords.config.yaml) (`configVersion: 1`). See the [Settings Reference](framework/README.md#settings-reference) for every key.

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Only when `decision.enabled: true` | Google AI Studio / Gemini Decisions API key passed via `x-goog-api-key` to `gemini-decision-2`. Never store keys in YAML. |
| `BUZZWORDS_CONFIG` | No | Override path to `buzzwords.config.yaml` (alternative to `--config <path>`). |

To enable the optional System 1 tier:

```powershell
# PowerShell (current session)
$env:GEMINI_API_KEY = "your-api-key"
```

```bash
# Bash / zsh
export GEMINI_API_KEY="your-api-key"
```

Then set `decision.enabled: true` in [framework/buzzwords.config.yaml](framework/buzzwords.config.yaml). `doctor` reports `"decisionKeyPresent": true` without printing the key.

## Project Layout

| Path | Role |
|---|---|
| [framework/](framework/README.md) | Self-contained TypeScript engine (`v0.2.0`), Agent Plugins `1.1.0` manifests, config, synthetic fixtures, and Vitest suite. |
| [CHANGELOG.md](CHANGELOG.md) | Release history and `v0.2.0` summary. |
| [LICENSE](LICENSE) | MIT license (`Copyright (c) 2026 Sai Jyothi Kumar`). |
| [spec/](spec/FOUNDATION.md) | Normalized Foundation Spec (`v1.1`, `§0`–`§20`), progressive-disclosure `chunks/`, `yaml/` templates/schemas, and `txt/` references. |
| `index/` | *(Generated, gitignored)* Compiled `graph.json` and `meta.json`. |
| `sources/` | *(Intentionally absent)* Reserved for future multi-domain MIT/open-source content. |

## Related

- Engine commands, architecture, and extension guide: [framework/README.md](framework/README.md)
- Knowledge-graph specification: [spec/FOUNDATION.md](spec/FOUNDATION.md)
- Reference pattern repo: [saijyothikumar/motion-pattern-selector](https://github.com/saijyothikumar/motion-pattern-selector)
