---
id: D185
name: d185-controlled-third-party-dependencies
domain: testing
type: entry
kind: decision
priority: situational
status: active
summary: "In routine deterministic E2E tests, stub uncontrolled external responses; separately exercise actual integrations where confidence in the external contract is required."
aliases:
  - "Controlled third-party dependencies"
source:
  url: "https://github.com/microsoft/playwright/blob/2f0ecd695e14ee0ea228030fe382326150d27805/docs/src/best-practices-js.md#L44-L57"
  license: "Apache-2.0"
---

# Controlled third-party dependencies

In routine deterministic E2E tests, stub uncontrolled external responses; separately exercise actual integrations where confidence in the external contract is required.
