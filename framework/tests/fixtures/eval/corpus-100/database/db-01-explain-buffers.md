---
id: DB-01
slug: explain-analyze-buffers
name: Inspect query plans with EXPLAIN (ANALYZE, BUFFERS)
type: entry
kind: pattern
domain: database
priority: always
applicability: conditional
status: active
summary: Diagnose slow SQL with EXPLAIN (ANALYZE, BUFFERS) comparing estimated vs actual rows and shared hit/read/temp blocks; remember ANALYZE actually executes the statement.
aliases: [EXPLAIN ANALYZE, query plan, BUFFERS, seq scan]
signals: "slow report query, query ignores index, unexpected sequential scan, plan regressed after upgrade"
facets:
  technologies: [postgresql, sql]
  concerns: [performance, reliability]
  intents: [debug, review]
  artifacts: [query, report]
  environments: [server]
source:
  url: https://www.postgresql.org/docs/current/using-explain.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Look for large row-estimate mismatches (stale stats or correlated columns needing `CREATE STATISTICS`), expression-wrapped predicates in `WHERE`, and missing partition keys. Run `EXPLAIN ANALYZE` safely on read-only replicas or wrapped in a rolled-back transaction for writes.

Skill pointer: `postgres-ai/postgresai` (`postgres-query-tuning`), `neondatabase/postgres-skills`.
