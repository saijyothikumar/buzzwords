---
id: D033
name: d033-queue-based-load-leveling
domain: reliability
type: entry
kind: rule
priority: situational
status: active
summary: "When arrivals are burstier than processing capacity, buffer work in a queue; size backlog and worker limits, bound latency and define overload and failure behavior."
aliases:
  - "Queue-based load leveling"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L645"
  license: "MIT"
---

# Queue-based load leveling

When arrivals are burstier than processing capacity, buffer work in a queue; size backlog and worker limits, bound latency and define overload and failure behavior.
