---
id: D194
name: d194-abortsignal-propagation
domain: frontend
type: entry
kind: rule
priority: situational
status: active
summary: "When cancellation is required, pass the query function's AbortSignal to each relevant network request; abandoning a component alone does not guarantee cancellation."
aliases:
  - "AbortSignal propagation"
source:
  url: "https://github.com/tanstack/query/blob/40991b1632e48d50b43c0016fdf4253bd78bc62e/docs/framework/react/guides/query-cancellation.md#L5-L40"
  license: "MIT"
---

# AbortSignal propagation

When cancellation is required, pass the query function's AbortSignal to each relevant network request; abandoning a component alone does not guarantee cancellation.
