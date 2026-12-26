---
id: RPT-02
slug: additive-vs-non-additive-measures
name: Distinguish additive from non-additive measures on rollups and exports
type: entry
kind: rule
domain: reporting
priority: always
applicability: mandatory
status: active
summary: Sums are additive; ratios, averages, percentages, and distinct counts are non-additive — recompute them from numerator/denominator components rather than averaging averages or re-aggregating exported rows.
aliases: [non-additive measure, semi-additive, average of averages, export totals mismatch]
signals: "Excel export total disagrees with dashboard, percentage rollup looks wrong, monthly unique count does not match sum of days"
facets:
  technologies: [sql, bi]
  concerns: [correctness]
  intents: [plan, implement, debug, review]
  artifacts: [report, dashboard, export]
  environments: [server, browser]
when: Rolling up metrics across time/groups or exporting summarized measures to CSV/Excel/BI tools.
then: Store/export additive numerator and denominator components separately and compute ratios/averages at the target grain.
source:
  url: https://www.postgresql.org/docs/current/functions-aggregate.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Always declare per-row rounding vs total-then-round semantics when reconciling summary reports against detail exports.

Skill pointer: `cube-js/cube-agent-skills`, `dbt-labs/dbt-agent-skills`.
