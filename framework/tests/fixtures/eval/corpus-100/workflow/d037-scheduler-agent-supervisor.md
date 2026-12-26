---
id: D037
name: d037-scheduler-agent-supervisor
domain: workflow
type: entry
kind: rule
priority: situational
status: active
summary: "When long-running distributed work needs coordinated execution and recovery, record action state and let a supervisor detect failures or stuck work; ensure reruns do not duplicate side effects."
aliases:
  - "Scheduler-agent-supervisor"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L721"
  license: "MIT"
---

# Scheduler-agent-supervisor

When long-running distributed work needs coordinated execution and recovery, record action state and let a supervisor detect failures or stuck work; ensure reruns do not duplicate side effects.
