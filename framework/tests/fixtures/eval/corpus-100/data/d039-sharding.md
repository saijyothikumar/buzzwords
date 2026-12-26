---
id: D039
name: d039-sharding
domain: data
type: entry
kind: rule
priority: situational
status: active
summary: "When one datastore partition is insufficient, distribute data across horizontal shards using an explicit partition key; account for hotspots, rebalancing and cross-shard operations."
aliases:
  - "Sharding"
source:
  url: "https://github.com/microsoft/skills/blob/a50fc3f32c922763fef923d8ce4623fd5badbf73/.github/skills/cloud-solution-architect/references/design-patterns.md#L759"
  license: "MIT"
---

# Sharding

When one datastore partition is insufficient, distribute data across horizontal shards using an explicit partition key; account for hotspots, rebalancing and cross-shard operations.
