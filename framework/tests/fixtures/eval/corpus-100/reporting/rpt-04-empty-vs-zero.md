---
id: RPT-04
slug: empty-vs-zero-timeseries
name: Distinguish missing data (empty/NULL) from true zero in charts and aggregates
type: entry
kind: antipattern
domain: reporting
priority: situational
applicability: recommended
status: active
summary: SQL SUM/AVG/MIN/MAX ignore NULLs, COUNT(col) skips NULLs, and GROUP BY date_trunc omits zero-event days; use generate_series only when zero is truly known, and label missing data distinctly from 0.
aliases: [empty vs zero, missing days time series, generate_series, NULL in aggregates]
signals: "chart drops quiet days, average looks too high because empty days skipped, no data rendered as zero"
facets:
  technologies: [postgresql, sql, html]
  concerns: [correctness, ux]
  intents: [implement, debug, review]
  artifacts: [report, dashboard, query]
  environments: [server, browser]
related: ["database:DB-05"]
source:
  url: https://www.postgresql.org/docs/current/functions-aggregate.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
"No data recorded" and "zero occurred" mean different things operationally — decide explicitly whether gaps should display as empty state, null break, or zero-filled bucket.
