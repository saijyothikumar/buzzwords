# Buzzwords

![version](https://img.shields.io/badge/version-v0.4.0-blue)
![spec](https://img.shields.io/badge/spec-v1.1-lightgrey)
![agent-plugins](https://img.shields.io/badge/Agent_Plugins-1.1.0-brightgreen)
![node](https://img.shields.io/badge/node-%3E%3D22.12-339933)

Portable engineering buzzword engine and specification for AI coding agents — cherry-picking concise, budgeted micro-checklists from categorized knowledge instead of bloated prompt skills.

> [!NOTE]
> Version `v0.4.0` ships self-contained packages for **Agent Plugins `1.1.0` & Claude Code** ([plugin/](plugin/buzzwords.config.yaml)) and **Antigravity IDE** ([plugin-antigravity/](plugin-antigravity/buzzwords.config.yaml)). Shipped `sources/` remain intentionally empty until domains are promoted (or supplied via a project overlay at `.buzzwords/sources/`); a reviewed 24-entry Angular/API/DB/Security/Reporting seed corpus is staged in `framework/tests/fixtures/eval/seed-corpus/`.

## Key Features

- **Self-contained multi-host plugins:** Single-file `esbuild` bundle (`bin/buzzwords.mjs`) plus generated manifests for **Agent Plugins `1.1.0`** (`plugin/plugin.json`, `plugin/hooks.json`), **Claude Code** (`plugin/.claude-plugin/plugin.json`, `plugin/hooks/hooks.json`, root `.claude-plugin/marketplace.json`), and **Antigravity IDE** (`plugin-antigravity/plugin.json`, named-hook `plugin-antigravity/hooks.json` with `PreInvocation` `invocationNum === 0` debounce).
- **Explicit host wire layer:** Hooks pass `--host agent-plugins-1.1`, `--host claude-code`, or `--host antigravity`, emit empty output (`""`) on no-op or errors, enforce `Stop` continuation loop guards, and claim harvest directives atomically once per session.
- **Root-keyed project isolation & overlay:** Resolves project scope via `--project-root`, Git worktree root (incl. linked `.git` files), or local `.buzzwords/project.yaml` marker; isolates state, parking, telemetry, and overlay indexes under `projects/<projectKey>/` with `SHADOWED_BY_PROJECT` diagnostics and zero writes inside plugin folders.
- **Unified discovery model:** Supports `aliases` (exact labels), `signals` (weaker symptom/discovery phrases that never unlock `niche` gates), indexed multi-valued `facets` (`--tech`, `--concern`, `--intent`, `--artifact`, `--env`), punctuation-safe technical tokenization (`C++`, `C#`, `.NET`, `Node.js`, `RxJS`, `@angular/core`, `HTTP/2`), safe array/prose parsing, and `AMBIGUOUS_REFERENCE` diagnostics.
- **Spec-exact compiler & lint:** Strict closed-list diagnostics (`INVALID_TYPE`, `INVALID_KIND`, `INVALID_PRIORITY`, `INVALID_APPLICABILITY`, `INVALID_STATUS`), `deprecated: true` support, per-kind schema fields (§3.6), bidirectional `kind: decision` conflict resolution (§19.3), split-domain merging (§20), and `buzzwords lint`.
- **Honest budgets & evaluation:** Final emitted delivery accounting (`deliveredFullUids` / `deliveredReferenceUids` / `deferredUids`), first-entry soft overflow, rich `buzzwords expand` (kind fields + provenance + Markdown body), offline vs. opt-in `--semantic` `eval` (`not_run` reporting, full TP+TN dormancy accuracy), and minimal zero-PII traces (`buzzwords trace`, `buzzwords feedback`).
- **Optional System 1 assist (`gemini-decision-2`):** Default off (`decision.enabled: false`). Configurable `maxRouteCandidates` / `rerankPoolSize`, pre-truncation reranking, post-semantic edge/minimum promotion, and `changedMembership` vs. `changedOrder` trace tracking.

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
| [plugin/](plugin/buzzwords.config.yaml) | Self-contained Agent Plugins `1.1.0` & Claude Code plugin (`v0.4.0`): manifests, `bin/buzzwords.mjs`, config, `skills/buzzwords/SKILL.md`, and `sources/`. |
| [plugin-antigravity/](plugin-antigravity/buzzwords.config.yaml) | Self-contained native Antigravity IDE plugin (`v0.4.0`): `plugin.json`, named-hook `hooks.json`, synced bundle/config/skill/sources. |
| `.claude-plugin/marketplace.json` | Generated Claude Code marketplace descriptor pointing at `./plugin`. |
| [framework/](framework/README.md) | Development TypeScript engine, generators, offline checks, synthetic fixtures, staged 24-entry seed corpus, eval baselines, and Vitest suite. |
| [spec/](spec/FOUNDATION.md) | Normalized Foundation Spec (`v1.1`, `§0`–`§20`), progressive-disclosure `chunks/`, `yaml/` templates/schemas, and `txt/` references. |
| [CHANGELOG.md](CHANGELOG.md) | Release history through `v0.4.0`. |
| [LICENSE](LICENSE) | MIT license (`Copyright (c) 2026 Sai Jyothi Kumar`). |
