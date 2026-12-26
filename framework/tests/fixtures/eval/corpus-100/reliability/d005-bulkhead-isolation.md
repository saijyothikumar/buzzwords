---
id: D005
name: d005-bulkhead-isolation
domain: reliability
type: entry
kind: rule
priority: situational
status: active
summary: "When one slow dependency or tenant could exhaust shared resources, isolate capacity pools or failure domains so unrelated critical work can continue."
aliases:
  - "Bulkhead isolation"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L113"
  license: "MIT"
---

# Bulkhead isolation

When one slow dependency or tenant could exhaust shared resources, isolate capacity pools or failure domains so unrelated critical work can continue.
