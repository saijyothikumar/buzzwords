---
id: D010
name: d010-compensating-transaction
domain: workflow
type: entry
kind: rule
priority: situational
status: active
summary: "When a distributed operation cannot be atomically rolled back, define business-level corrective actions for completed steps; compensation may not restore the exact prior state and can fail independently."
aliases:
  - "Compensating transaction"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L208"
  license: "MIT"
---

# Compensating transaction

When a distributed operation cannot be atomically rolled back, define business-level corrective actions for completed steps; compensation may not restore the exact prior state and can fail independently.
