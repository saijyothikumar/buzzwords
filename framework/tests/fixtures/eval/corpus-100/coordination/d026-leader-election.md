---
id: D026
name: d026-leader-election
domain: coordination
type: entry
kind: rule
priority: situational
status: active
summary: "When exactly one instance must coordinate a shared operation, elect a leader with an explicit failure/recovery mechanism; ensure old leaders cannot continue unsafe work after losing ownership."
aliases:
  - "Leader election"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L512"
  license: "MIT"
---

# Leader election

When exactly one instance must coordinate a shared operation, elect a leader with an explicit failure/recovery mechanism; ensure old leaders cannot continue unsafe work after losing ownership.
