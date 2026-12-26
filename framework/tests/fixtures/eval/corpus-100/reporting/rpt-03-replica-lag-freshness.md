---
id: RPT-03
slug: read-replica-lag-and-freshness
name: Route read-your-writes to primary and label report freshness
type: entry
kind: decision
domain: reporting
priority: situational
applicability: conditional
status: active
summary: Dashboards on read replicas or materialized views show stale snapshots; surface an explicit as-of / last-refreshed timestamp and route post-write confirmations to the primary (not a lagging replica).
aliases: [replica lag, materialized view freshness, as-of timestamp, read-your-writes]
signals: "just saved change does not show on dashboard, report looks hours behind, analytics slows down production DB"
facets:
  technologies: [postgresql, sql]
  concerns: [reliability, correctness, performance]
  intents: [plan, implement, debug, review]
  artifacts: [report, dashboard, service]
  environments: [server, browser]
if:
  - "User just mutated data or workflow requires immediate consistency"
then:
  - "Read from primary (or LSN-pinned read) instead of a lagging replica"
else: "Serve heavy analytical queries from a replica or refreshed summary/materialized view and display an explicit data as-of timestamp"
source:
  url: https://www.postgresql.org/docs/current/sql-refreshmaterializedview.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Remember: `REFRESH MATERIALIZED VIEW` blocks reads unless run `CONCURRENTLY` (which requires a unique index).

Skill pointer: `metabase/agent-skills`, `duckdb/duckdb-skills`.
