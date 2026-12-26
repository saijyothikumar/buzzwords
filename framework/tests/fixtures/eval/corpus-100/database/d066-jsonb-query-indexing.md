---
id: D066
name: d066-jsonb-query-indexing
domain: database
type: entry
kind: rule
priority: situational
status: active
summary: "For repeated JSONB containment or path queries, select an appropriate GIN operator class or expression index for the operators used; measure update cost and selectivity."
aliases:
  - "JSONB query indexing"
source:
  url: "https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices/references/advanced-jsonb-indexing.md"
  license: "MIT"
---

# JSONB query indexing

For repeated JSONB containment or path queries, select an appropriate GIN operator class or expression index for the operators used; measure update cost and selectivity.
