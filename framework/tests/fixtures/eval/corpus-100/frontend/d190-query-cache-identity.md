---
id: D190
name: d190-query-cache-identity
domain: frontend
type: entry
kind: rule
priority: situational
status: active
summary: "Include variables on which a TanStack Query fetch depends in its query key; distinct resources or scopes must not inadvertently share cached results."
aliases:
  - "Query-cache identity"
source:
  url: "https://github.com/tanstack/query/blob/40991b1632e48d50b43c0016fdf4253bd78bc62e/docs/framework/react/guides/query-keys.md#L27-L97"
  license: "MIT"
---

# Query-cache identity

Include variables on which a TanStack Query fetch depends in its query key; distinct resources or scopes must not inadvertently share cached results.
