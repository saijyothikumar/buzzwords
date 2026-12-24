---
id: DB-02
slug: composite-partial-concurrent-indexes
name: Design composite, partial, and lock-safe concurrent indexes
type: entry
kind: rule
domain: database
priority: situational
applicability: conditional
status: active
summary: Order composite B-tree keys equality -> range -> sort, prefer partial indexes for hot subsets (e.g. deleted_at IS NULL), and build production indexes CONCURRENTLY to avoid blocking writes.
aliases: [composite index, partial index, covering index, INCLUDE, CREATE INDEX CONCURRENTLY]
signals: "unique constraint blocks recreating deleted row, migration locks production table, slow sort after filter"
facets:
  technologies: [postgresql, sql]
  concerns: [performance, reliability]
  intents: [plan, implement, review]
  artifacts: [schema, migration, query]
  environments: [server]
when: Adding indexes or uniqueness constraints on production tables.
then: Match leftmost prefix to query filters (equality, range, sort), add partial WHERE clauses on soft-deletable tables, use INCLUDE for covering index-only scans, and run CREATE INDEX CONCURRENTLY outside a transaction block.
unless: Creating a new empty table where locking has zero production impact.
source:
  url: https://www.postgresql.org/docs/current/indexes-partial.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Every index slows writes and vacuum; drop unused indexes and consider BRIN for huge append-only time-series tables or GIN/trigram for leading-wildcard text search (`ilike '%term%'`).

Skill pointer: `supabase/agent-skills`, `timescale/pg-aiguide`, `postgres-ai/postgresai`.
