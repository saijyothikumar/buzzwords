---
name: buzzwords
description: Selects compact, high-signal 1-line engineering buzzword micro-checklists from a compiled graph index during planning and coding; reports covered vs. missing domains; stages reusable session-learned buzzwords for review. Use when planning features, reviewing changes, or checking domain coverage; not for authoring domain content from scratch without approval.
---

# Buzzwords Engine Skill (L1/L2 Discovery Wrapper)

This skill connects any Agent Plugins 1.1–compatible harness to the Buzzwords
engine located in `framework/`.

## Operating Modes

1. **Select (Planning / Prompting):** Run `buzzwords match "<goal>"` (or let the
   `UserPromptSubmit` hook inject it automatically) to get a budgeted micro-checklist
   plus a Covered vs. Missing domain line.
2. **Audit (Reviewing):** Run `buzzwords audit` to print the canonical audit table
   header (`Severity | ID | Present? | Gate passed? | Fallback present? | Finding`)
   scoped strictly to items present or requested.
3. **Harvest (End of Session):** When enabled in `buzzwords.config.yaml`, stage
   generalizable candidate buzzwords via `buzzwords harvest` into `.state/parking/`
   for optional reviewer-agent checks and human approval before modifying `sources/`.

## Commands

- `node dist/cli.js doctor` — check config, index freshness, and harness adapter.
- `node dist/cli.js build` — compile heterogeneous `sources/` into `index/graph.json`.
- `node dist/cli.js match "<prompt>"` — dry-run matching and budgeted checklist output.
- `node dist/cli.js expand <uid|id|slug>` — inspect a single concept with full metadata and graph edges.
- `node dist/cli.js audit [minimums...]` — print the canonical audit output **template** (not automated scanning).
- `node dist/cli.js trace [--limit N] [--id <traceId>]` — inspect minimal zero-PII selection traces.
- `node dist/cli.js feedback --trace <id> --uid <uid> --verdict <verdict>` — record lightweight concept feedback.
- `node dist/cli.js probe <file>` — run declarative routing probe tests.
