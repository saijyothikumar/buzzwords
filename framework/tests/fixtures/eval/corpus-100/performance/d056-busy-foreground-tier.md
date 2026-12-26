---
id: D056
name: d056-busy-foreground-tier
domain: performance
type: entry
kind: antipattern
priority: situational
status: active
summary: "When CPU-intensive work blocks request handlers or UI responsiveness, move suitable work out of the foreground path and measure end-to-end completion and concurrency effects."
aliases:
  - "Busy foreground tier"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/performance-antipatterns.md#L32"
  license: "MIT"
---

# Busy foreground tier

When CPU-intensive work blocks request handlers or UI responsiveness, move suitable work out of the foreground path and measure end-to-end completion and concurrency effects.
