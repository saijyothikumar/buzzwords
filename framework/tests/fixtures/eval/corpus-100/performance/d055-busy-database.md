---
id: D055
name: d055-busy-database
domain: performance
type: entry
kind: antipattern
priority: situational
status: active
summary: "When formatting or expensive non-data computations dominate database time, measure whether moving appropriate work to an application tier reduces contention; retain useful set-based filtering and aggregation and avoid excess data"
aliases:
  - "Busy database"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/performance-antipatterns.md#L7"
  license: "MIT"
---

# Busy database

When formatting or expensive non-data computations dominate database time, measure whether moving appropriate work to an application tier reduces contention; retain useful set-based filtering and aggregation and avoid excess data transfer.
