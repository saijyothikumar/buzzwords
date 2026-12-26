---
id: D011
name: d011-competing-consumers
domain: messaging
type: entry
kind: rule
priority: situational
status: active
summary: "For independent queued work, allow multiple consumers to process the same queue in parallel; verify acknowledgment, retry and per-item idempotency assumptions."
aliases:
  - "Competing consumers"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L227"
  license: "MIT"
---

# Competing consumers

For independent queued work, allow multiple consumers to process the same queue in parallel; verify acknowledgment, retry and per-item idempotency assumptions.
