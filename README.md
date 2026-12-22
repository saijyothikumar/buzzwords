# Buzzwords

![version](https://img.shields.io/badge/version-v0.3.0-blue)
![spec](https://img.shields.io/badge/spec-v1.1-lightgrey)
![agent-plugins](https://img.shields.io/badge/Agent_Plugins-1.1.0-brightgreen)
![node](https://img.shields.io/badge/node-%3E%3D22.12-339933)

Portable engineering buzzword engine and specification for AI coding agents — cherry-picking concise, budgeted micro-checklists from categorized knowledge instead of bloated prompt skills.

> [!NOTE]
> Version `v0.3.0` ships the **self-contained dual-host `plugin/` package, engine, and normalized specification**. The shipped `plugin/sources/` content layer is intentionally empty until real domains are ingested (or supplied via a project overlay at `.buzzwords/sources/`).

## Key Features

- **Self-contained dual-host `plugin/`:** Single-file `esbuild` bundle (`plugin/bin/buzzwords.mjs`) plus generated manifests for both **Agent Plugins `1.1.0`** (`plugin/plugin.json`, `plugin/hooks.json`) and **Claude Code** (`plugin/.claude-plugin/plugin.json`, `plugin/hooks/hooks.json`, root `.claude-plugin/marketplace.json`). No `package.json`, `node_modules`, `src/`, `tests/`, or `dist/` ship inside `plugin/`.
- **Explicit host wire layer:** Hooks pass `--host agent-plugins-1.1` or `--host claude-code`, print empty output (`""`) on no-op or errors (never `{}`), enforce `Stop` continuation loop guards, and claim harvest directives atomically once per session.
- **Project knowledge overlay:** Shipped `plugin/sources/` layers cleanly with optional `.buzzwords/sources/` walked up from the project working directory (stopping at `.git`), with `SHADOWED_BY_PROJECT` info diagnostics.
- **Zero-write-in-plugin state:** Hooks write to `PLUGIN_DATA` / `CLAUDE_PLUGIN_DATA`; bundled CLI commands default to `BUZZWORDS_DATA` or per-user state (`%LOCALAPPDATA%\buzzwords` on Windows, `$XDG_STATE_HOME/buzzwords` or `~/.local/state/buzzwords` elsewhere).
- **Spec-exact compiler & lint:** Strict closed-list diagnostics (`INVALID_TYPE`, `INVALID_KIND`, `INVALID_PRIORITY`, `INVALID_APPLICABILITY`, `INVALID_STATUS`), `deprecated: true` support, per-kind schema fields (§3.6), bidirectional `kind: decision` conflict resolution (§19.3), split-domain merging (§20), and `buzzwords lint`.
- **Precise retrieval & honest budgets:** Evidence-only `minScore`, exact-match gate for `niche` entries, word-boundary triggers/negative triggers, post-truncation `emittedUids`, adaptive soft/hard token caps, progressive disclosure (`buzzwords expand`), and minimal zero-PII traces (`buzzwords trace`, `buzzwords feedback`).
- **Optional System 1 assist (`gemini-decision-2`):** Default off (`decision.enabled: false`). Single-pass batched entry scoring (`<=60` entries), candidate re-ranking, and post-privacy-check generalizability screening with fail-open fallback.

## Prerequisites

- **Node.js** `>= 22.12.0` (matches `vitest@5.1.2`; tested on `v24.21.0`) and `npm`
- **Optional:** `GEMINI_API_KEY` environment variable (only needed if `decision.enabled: true`)

## Development & Release Commands

```bash
npm --prefix framework install
npm --prefix framework run release        # build, test, bundle, generate manifests
npm --prefix framework run release:check  # verify committed bundle & manifests match source
npm --prefix framework run check:hosts    # offline JSON schema + live dual-host hook checks
npm --prefix framework run check:install  # simulated clean installs with spaces + overlay checks
```

## Quick Start (Bundled CLI)

```bash
node plugin/bin/buzzwords.mjs doctor
node plugin/bin/buzzwords.mjs build
node plugin/bin/buzzwords.mjs lint
node plugin/bin/buzzwords.mjs match "add snappy button press animation"
node plugin/bin/buzzwords.mjs expand motion:BT-02
node plugin/bin/buzzwords.mjs audit BT-01
node plugin/bin/buzzwords.mjs trace --limit 20
node plugin/bin/buzzwords.mjs eval framework/tests/fixtures/eval/retrieval-eval.yaml --json
```

## Project Layout

| Path | Role |
|---|---|
| [plugin/](plugin/buzzwords.config.yaml) | Self-contained installable plugin (`v0.3.0`): generated host manifests, `bin/buzzwords.mjs`, `buzzwords.config.yaml`, `skills/buzzwords/SKILL.md`, and `sources/`. |
| `.claude-plugin/marketplace.json` | Generated Claude Code marketplace descriptor pointing at `./plugin`. |
| [framework/](framework/README.md) | Development TypeScript engine, generators, offline checks, synthetic fixtures, eval baselines, and Vitest suite. |
| [spec/](spec/FOUNDATION.md) | Normalized Foundation Spec (`v1.1`, `§0`–`§20`), progressive-disclosure `chunks/`, `yaml/` templates/schemas, and `txt/` references. |
| [CHANGELOG.md](CHANGELOG.md) | Release history through `v0.3.0`. |
| [LICENSE](LICENSE) | MIT license (`Copyright (c) 2026 Sai Jyothi Kumar`). |
