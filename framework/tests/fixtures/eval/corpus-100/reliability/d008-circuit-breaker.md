---
id: D008
name: d008-circuit-breaker
domain: reliability
type: entry
kind: rule
priority: situational
status: active
summary: "For repeated failures from a remote dependency, temporarily stop attempting calls and allow controlled recovery probes; distinguish transient failure from a legitimate application error."
aliases:
  - "Circuit breaker"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L170"
  license: "MIT"
---

# Circuit breaker

For repeated failures from a remote dependency, temporarily stop attempting calls and allow controlled recovery probes; distinguish transient failure from a legitimate application error.
