---
id: D191
name: d191-freshness-versus-cache-retention
domain: frontend
type: entry
kind: decision
priority: situational
status: active
summary: "Configure staleTime to reflect data freshness requirements and distinguish it from the retention of inactive cached queries; do not assume cached data means fresh data."
aliases:
  - "Freshness versus cache retention"
source:
  url: "https://github.com/tanstack/query/blob/40991b1632e48d50b43c0016fdf4253bd78bc62e/docs/framework/react/guides/important-defaults.md#L8-L29"
  license: "MIT"
---

# Freshness versus cache retention

Configure staleTime to reflect data freshness requirements and distinguish it from the retention of inactive cached queries; do not assume cached data means fresh data.
