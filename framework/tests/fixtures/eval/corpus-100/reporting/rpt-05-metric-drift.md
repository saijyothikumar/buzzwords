---
id: RPT-05
slug: metric-drift-and-date-ambiguity
name: Govern canonical metric definitions and explicit date/filter semantics
type: entry
kind: principle
domain: reporting
priority: always
applicability: mandatory
status: active
summary: Define each KPI once (grain, exact date field, inclusive/exclusive bounds, status exclusions, owner) so two reports never silently disagree on "revenue" or "what counts as a sale."
aliases: [metric drift, semantic layer, date field ambiguity, filter mismatch]
signals: "filters disagree across reports, what counts as a sale, two dashboards show different revenue, start and end of day disagree"
facets:
  technologies: [sql, bi]
  concerns: [correctness, maintainability]
  intents: [plan, review]
  artifacts: [report, dashboard]
  environments: [server]
related: ["reporting:RPT-01", "database:DB-05"]
source:
  url: https://www.postgresql.org/docs/current/functions-datetime.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Always clarify with stakeholders which date column (`created_at` vs `completed_at` vs `invoiced_at`), timezone, and refund/cancellation treatment define a metric — never guess silently.

Skill pointer: `cube-js/cube-agent-skills`, `dbt-labs/dbt-agent-skills`, `metabase/agent-skills`.
