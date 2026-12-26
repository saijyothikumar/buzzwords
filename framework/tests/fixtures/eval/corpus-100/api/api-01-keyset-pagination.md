---
id: API-01
slug: keyset-cursor-pagination
name: Keyset cursor pagination with deterministic tiebreaker
type: entry
kind: decision
domain: api
priority: situational
applicability: conditional
status: active
summary: Prefer opaque keyset cursors with a unique tiebreaker (e.g. created_at, id) over deep offset pagination; keep filters and sort stable across a walk and make expensive COUNT(*) opt-in.
aliases: [cursor pagination, keyset pagination, tiebreaker ordering, opaque cursor]
signals: "duplicate rows on next page, missing records while paginating, loading all records, deep page times out"
facets:
  technologies: [http, sql, postgresql]
  concerns: [correctness, performance]
  intents: [plan, implement, debug, review]
  artifacts: [api, report, query]
  environments: [server]
if:
  - "Dataset is large, frequently mutated, or exported/walked across deep pages"
then:
  - "Use opaque keyset cursor with a deterministic unique tiebreaker (e.g. (created_at, id)), validate filters stay constant, and defer expensive COUNT(*)"
else: "Offset pagination is acceptable for bounded, small, low-churn admin lists with explicit max-page limits"
source:
  url: https://www.rfc-editor.org/info/rfc9110
  license: IETF
  fetched: "2026-12-23"
---
Changing filters mid-walk invalidates an existing cursor. Sign/MAC cursors if leaking sort values or allowing client tampering violates access boundaries.

Skill pointer: `wshobson/agents` (`api-design-principles`).
