# Changelog

All notable changes to Buzzwords are documented in this file.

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
