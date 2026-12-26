---
id: D020
name: d020-gateway-aggregation
domain: api
type: entry
kind: rule
priority: situational
status: active
summary: "When a client requires several backend results for one operation, consider aggregating requests at a gateway; bound fan-out latency, partial failures and coupling."
aliases:
  - "Gateway aggregation"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L398"
  license: "MIT"
---

# Gateway aggregation

When a client requires several backend results for one operation, consider aggregating requests at a gateway; bound fan-out latency, partial failures and coupling.
