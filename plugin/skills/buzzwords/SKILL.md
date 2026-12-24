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

Always pass `--project-root <workspace>` (or run the absolute path to `bin/buzzwords.mjs` from your project root) so project isolation and `.buzzwords/sources/` overlays resolve to the active project rather than this skill's directory. CLI writes default to `BUZZWORDS_DATA` or your per-user state directory, never inside the plugin folder.

- `node ../../bin/buzzwords.mjs doctor --project-root <workspace>` — check config, project scope, index state, and decision key presence.
- `node ../../bin/buzzwords.mjs build --project-root <workspace>` — compile shipped and overlay sources into the project's graph index.
- `node ../../bin/buzzwords.mjs lint --project-root <workspace>` — run spec quality gates on the effective compiled graph.
- `node ../../bin/buzzwords.mjs match --project-root <workspace> "<prompt>"` — dry-run matching and budgeted checklist output.
- `node ../../bin/buzzwords.mjs expand --project-root <workspace> <uid|id|slug>` — inspect a single concept with full metadata, kind fields, provenance, Markdown body, and graph edges.
- `node ../../bin/buzzwords.mjs audit [minimums...]` — print the canonical audit output **template**.
- `node ../../bin/buzzwords.mjs trace --project-root <workspace> [--limit N] [--id <traceId>]` — inspect minimal zero-PII selection traces for the active project scope.
- `node ../../bin/buzzwords.mjs feedback --project-root <workspace> --trace <id> --uid <uid> --verdict <verdict>` — record lightweight concept feedback.
- `node ../../bin/buzzwords.mjs eval --project-root <workspace> <file> [--semantic]` — run offline lexical eval (or opt-in live semantic eval with `--semantic`).
- `node ../../bin/buzzwords.mjs probe --project-root <workspace> <file>` — run declarative routing probe tests.
