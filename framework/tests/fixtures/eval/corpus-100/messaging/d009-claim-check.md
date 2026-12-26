---
id: D009
name: d009-claim-check
domain: messaging
type: entry
kind: rule
priority: situational
status: active
summary: "When message payloads exceed practical broker limits, put the payload in a separate durable store and transmit a reference; secure access and coordinate retention with consumption."
aliases:
  - "Claim check"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L189"
  license: "MIT"
---

# Claim check

When message payloads exceed practical broker limits, put the payload in a separate durable store and transmit a reference; secure access and coordinate retention with consumption.
