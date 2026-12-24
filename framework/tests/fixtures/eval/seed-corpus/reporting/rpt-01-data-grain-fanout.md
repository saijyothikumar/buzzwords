---
id: RPT-01
slug: data-grain-and-fanout
name: Declare data grain before joining or aggregating facts
type: entry
kind: principle
domain: reporting
priority: always
applicability: mandatory
status: active
summary: State the exact row grain (e.g. order vs line item vs customer-day) before summing; joining a one-to-many table fans out fact rows and double-counts SUM — fix grain instead of papering over with DISTINCT.
aliases: [data grain, fan-out join, double counting, one-to-many inflation]
signals: "numbers don't add up, revenue doubled after join, SUM inflated after adding tags table"
facets:
  technologies: [sql, postgresql, bi]
  concerns: [correctness]
  intents: [plan, implement, debug, review]
  artifacts: [report, query, dashboard]
  environments: [server]
related: ["database:DB-04"]
source:
  url: https://cheatsheetseries.owasp.org/cheatsheets/Business_Logic_Security_Cheat_Sheet.html
  license: CC-BY-SA-4.0
  fetched: "2026-12-23"
---
`COUNT(DISTINCT id)` is appropriate for distinct entity populations, but wrapping a fanned-out `SUM` in `DISTINCT` hides the real join-grain bug. Pre-aggregate the child table to the parent grain before joining.

Skill pointer: `dbt-labs/dbt-agent-skills`, `looker-open-source/looker-skills`.
