---
id: DB-04
slug: soft-delete-filter-leaks
name: Enforce soft-delete exclusion across raw SQL, exports, and caches
type: entry
kind: antipattern
domain: database
priority: always
applicability: conditional
status: active
summary: ORM default soft-delete scopes do not cover raw SQL, report exports, materialized views, or caches; bake deleted_at IS NULL into explicit views/queries and partial unique indexes.
aliases: [soft delete leak, deleted_at IS NULL, tombstone rows]
signals: "deleted records reappear in report, export includes removed customers, dashboard totals higher than app list"
facets:
  technologies: [postgresql, sql, orm]
  concerns: [correctness, security]
  intents: [implement, debug, review, test]
  artifacts: [query, report, cache]
  environments: [server]
related: ["database:DB-02", "reporting:RPT-01"]
source:
  url: https://www.postgresql.org/docs/current/indexes-partial.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Include a regression test creating and soft-deleting a row, then querying every reporting, export, and cached endpoint to confirm exclusion.
