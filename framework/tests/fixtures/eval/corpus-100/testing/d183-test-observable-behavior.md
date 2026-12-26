---
id: D183
name: d183-test-observable-behavior
domain: testing
type: entry
kind: rule
priority: situational
status: active
summary: "Prefer tests that assert externally meaningful results over incidental implementation details unless the internal contract itself is the behavior being tested."
aliases:
  - "Test observable behavior"
source:
  url: "https://github.com/microsoft/playwright/blob/2f0ecd695e14ee0ea228030fe382326150d27805/docs/src/best-practices-js.md#L10-L16"
  license: "Apache-2.0"
---

# Test observable behavior

Prefer tests that assert externally meaningful results over incidental implementation details unless the internal contract itself is the behavior being tested.
