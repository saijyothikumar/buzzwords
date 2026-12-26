---
id: D021
name: d021-gateway-offloading
domain: api
type: entry
kind: rule
priority: situational
status: active
summary: "When multiple services repeat a shared cross-cutting concern, consider placing that functionality in a gateway; avoid moving domain logic into a single shared bottleneck."
aliases:
  - "Gateway offloading"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L417"
  license: "MIT"
---

# Gateway offloading

When multiple services repeat a shared cross-cutting concern, consider placing that functionality in a gateway; avoid moving domain logic into a single shared bottleneck.
