---
id: D044
name: d044-valet-key
domain: security
type: entry
kind: rule
priority: situational
status: active
summary: "When clients should access a particular resource directly without broad credentials, issue short-lived narrowly scoped access tokens; enforce resource, permission, expiry and revocation assumptions."
aliases:
  - "Valet key"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L854"
  license: "MIT"
---

# Valet key

When clients should access a particular resource directly without broad credentials, issue short-lived narrowly scoped access tokens; enforce resource, permission, expiry and revocation assumptions.
