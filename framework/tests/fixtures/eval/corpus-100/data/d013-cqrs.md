---
id: D013
name: d013-cqrs
domain: data
type: entry
kind: rule
priority: situational
status: active
summary: "When read and write workloads have substantially different shape or scaling needs, separate command and query interfaces/models; define synchronization lag, and avoid assuming separate databases or event sourcing are mandatory."
aliases:
  - "CQRS"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L265"
  license: "MIT"
---

# CQRS

When read and write workloads have substantially different shape or scaling needs, separate command and query interfaces/models; define synchronization lag, and avoid assuming separate databases or event sourcing are mandatory.
