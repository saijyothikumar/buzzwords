---
id: D193
name: d193-query-retry-policy
domain: frontend
type: entry
kind: decision
priority: situational
status: active
summary: "Check the library's default retry behavior and set appropriate bounds or predicates for the request; permanent failures and expensive requests need not be retried repeatedly."
aliases:
  - "Query retry policy"
source:
  url: "https://github.com/tanstack/query/blob/40991b1632e48d50b43c0016fdf4253bd78bc62e/docs/framework/react/guides/important-defaults.md#L33-L35"
  license: "MIT"
---

# Query retry policy

Check the library's default retry behavior and set appropriate bounds or predicates for the request; permanent failures and expensive requests need not be retried repeatedly.
