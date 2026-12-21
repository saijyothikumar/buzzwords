---
name: cache-invalidation-on-write
slug: cache-invalidation-on-write
id: BE-01
type: entry
kind: rule
priority: always
applicability: mandatory
status: active
domain: backend
when: "a write modifies cached state"
then: "invalidate or update the cache entry before returning"
aliases: [stale cache fix, write invalidation]
tags: [cache, consistency]
custom_vendor_field: preserved-in-extras
source:
  url: https://example.com/cache-spec
  license: MIT
  author: fixture
  fetched: 2026-12-22
---

Prevents serving stale reads immediately after mutations.
