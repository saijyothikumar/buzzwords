---
id: DB-05
slug: currency-numeric-and-timezone-trunc
name: Use exact numeric types for money and explicit timezones in date_trunc
type: entry
kind: rule
domain: database
priority: always
applicability: mandatory
status: active
summary: Store money as NUMERIC(p,s) or integer minor units (never IEEE-754 float), and use 3-argument date_trunc('day', timestamptz, tz) so daily buckets stay timezone-explicit and IMMUTABLE (PG 16+).
aliases: [currency float bug, minor units, NUMERIC, date_trunc timezone, UTC bucket drift]
signals: "totals off by a penny, sales appear on wrong day, midnight shift in dashboard, rounding mismatch"
facets:
  technologies: [postgresql, sql]
  concerns: [correctness]
  intents: [plan, implement, debug, review]
  artifacts: [schema, query, report]
  environments: [server]
when: Storing monetary amounts or grouping timestamps into day/month/fiscal buckets.
then: Use NUMERIC(p,s) or integer minor units with documented rounding rules, and pass the explicit business or UTC timezone as the 3rd argument to date_trunc.
unless: Non-financial approximate analytics where exact decimal rounding is explicitly not required.
source:
  url: https://www.postgresql.org/docs/current/functions-datetime.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
In PostgreSQL 16+, `date_trunc('day', ts, 'UTC')` (3-arg `timestamptz`) is `IMMUTABLE` and can back expression indexes, unlike the session-dependent 2-arg form (`STABLE`). Declare whether a calendar is UTC, tenant-local, or fiscal rather than assuming `Jan 1`.
