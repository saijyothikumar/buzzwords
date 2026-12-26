---
id: D184
name: d184-isolated-browser-test-state
domain: testing
type: entry
kind: rule
priority: situational
status: active
summary: "Give each end-to-end test independent browser storage, cookies and required test data; reusable authentication setup must not create order-dependent mutations between cases."
aliases:
  - "Isolated browser-test state"
source:
  url: "https://github.com/microsoft/playwright/blob/2f0ecd695e14ee0ea228030fe382326150d27805/docs/src/best-practices-js.md#L16-L44"
  license: "Apache-2.0"
---

# Isolated browser-test state

Give each end-to-end test independent browser storage, cookies and required test data; reusable authentication setup must not create order-dependent mutations between cases.
