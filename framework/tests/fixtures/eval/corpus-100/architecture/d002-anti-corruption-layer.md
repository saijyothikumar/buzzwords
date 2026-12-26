---
id: D002
name: d002-anti-corruption-layer
domain: architecture
type: entry
kind: rule
priority: situational
status: active
summary: "When integrating incompatible legacy or bounded-context models, translate contracts at an explicit adapter boundary so the consuming domain does not inherit the external model."
aliases:
  - "Anti-corruption layer"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L56"
  license: "MIT"
---

# Anti-corruption layer

When integrating incompatible legacy or bounded-context models, translate contracts at an explicit adapter boundary so the consuming domain does not inherit the external model.
