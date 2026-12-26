---
id: D004
name: d004-backends-for-frontends
domain: api
type: entry
kind: rule
priority: situational
status: active
summary: "When client types have meaningfully different payload, latency or release needs, consider client-specific backend interfaces; avoid duplicating domain rules across them."
aliases:
  - "Backends for frontends"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L94"
  license: "MIT"
---

# Backends for frontends

When client types have meaningfully different payload, latency or release needs, consider client-specific backend interfaces; avoid duplicating domain rules across them.
