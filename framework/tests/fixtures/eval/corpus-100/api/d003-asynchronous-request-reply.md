---
id: D003
name: d003-asynchronous-request-reply
domain: api
type: entry
kind: rule
priority: situational
status: active
summary: "When work takes longer than a normal request budget, acknowledge acceptance and expose durable operation status/results so clients do not need a long-lived blocking request; define terminal errors and expiration."
aliases:
  - "Asynchronous request-reply"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L75"
  license: "MIT"
---

# Asynchronous request-reply

When work takes longer than a normal request budget, acknowledge acceptance and expose durable operation status/results so clients do not need a long-lived blocking request; define terminal errors and expiration.
