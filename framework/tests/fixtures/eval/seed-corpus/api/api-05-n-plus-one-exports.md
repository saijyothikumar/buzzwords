---
id: API-05
slug: n-plus-one-and-export-limits
name: Prevent N+1 queries and bound report exports
type: entry
kind: antipattern
domain: api
priority: always
applicability: mandatory
status: active
summary: List endpoints must avoid per-item queries (N+1) with query-count tests, and large exports must stream or run async with explicit row limits, statement timeouts, and concurrency caps.
aliases: [N+1 query, streaming CSV export, async export job, query count assertion]
signals: "endpoint gets slower as rows grow, export crashes server memory, a few downloads exhaust connection pool"
facets:
  technologies: [http, sql, orm]
  concerns: [performance, reliability]
  intents: [plan, implement, debug, review, test]
  artifacts: [api, report, query]
  environments: [server]
related: [DB-01, DB-03]
source:
  url: https://www.postgresql.org/docs/current/using-explain.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Replace per-row repository lookups (`session.get()` in loops, lazy ORM attributes) with joins or batched `IN` queries — not caches. Be careful of false positives in count-based detectors (legitimate paginated batches/polling). For CSV exports, stream from a cursor/snapshot under a concurrency cap so three concurrent exports cannot starve the pool.

Skill pointer: `prisma/skills` (if Prisma), `grafana/skills` (`k6`).
