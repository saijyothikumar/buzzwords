---
id: D175
name: d175-snapshot-staleness-versus-grain-mismatch
domain: reporting
type: entry
kind: diagnostic
priority: situational
status: active
summary: "When a current-state report disagrees with event history, compare the last valid event per entity with the snapshot; separately check filters and join fan-out before changing aggregation."
aliases:
  - "Snapshot staleness versus grain mismatch"
source:
  url: "https://github.com/metabase/agent-skills/blob/215be67b74480aff0a2b8bd4b08a8a94145b6155/skills/metabase-rde/v1/references/diagnose-number-disagreements.md#L18-L31"
  license: "MIT"
---

# Snapshot staleness versus grain mismatch

When a current-state report disagrees with event history, compare the last valid event per entity with the snapshot; separately check filters and join fan-out before changing aggregation.
