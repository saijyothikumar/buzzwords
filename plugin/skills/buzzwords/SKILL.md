---
name: buzzwords
description: Selects compact, high-signal engineering buzzword micro-checklists from a compiled graph index during planning and coding; stages reusable session-learned buzzwords for review. Use when planning features, reviewing changes, or checking domain coverage; not for authoring domain content from scratch without approval.
---

# Buzzwords Engine Skill (L1/L2 Discovery Wrapper)

This skill connects Agent Plugins 1.1 and Claude Code hosts to the bundled Buzzwords CLI inside `plugin/`.

## Operating Modes

1. **Select (Planning / Prompting):** Run `match "<goal>"` (or let `UserPromptSubmit` inject it) to get a budgeted micro-checklist.
2. **Audit (Reviewing):** Run `audit` to print the canonical audit output **template** scoped strictly to items present or requested.
3. **Harvest (End of Session):** When enabled in `buzzwords.config.yaml`, stage generalizable candidate buzzwords via `harvest` into the plugin data directory's `parking/` queue for human approval before modifying `sources/`.

## Commands

Run these commands from this skill's folder; `../../bin/buzzwords.mjs` is the plugin's bundled CLI (CLI writes default to `BUZZWORDS_DATA` or your per-user state directory, never inside `plugin/`).

- `node ../../bin/buzzwords.mjs doctor` — check config, index state, and decision key presence.
- `node ../../bin/buzzwords.mjs build` — compile shipped and overlay sources into the graph index.
- `node ../../bin/buzzwords.mjs lint` — run spec quality gates on the compiled graph.
- `node ../../bin/buzzwords.mjs match "<prompt>"` — dry-run matching and budgeted checklist output.
- `node ../../bin/buzzwords.mjs expand <uid|id|slug>` — inspect a single concept with full metadata and graph edges.
- `node ../../bin/buzzwords.mjs audit [minimums...]` — print the canonical audit output **template**.
- `node ../../bin/buzzwords.mjs trace [--limit N] [--id <traceId>]` — inspect minimal zero-PII selection traces.
- `node ../../bin/buzzwords.mjs feedback --trace <id> --uid <uid> --verdict <verdict>` — record lightweight concept feedback.
- `node ../../bin/buzzwords.mjs eval <file>` — run unified evaluation metrics against a suite.
- `node ../../bin/buzzwords.mjs probe <file>` — run declarative routing probe tests.
