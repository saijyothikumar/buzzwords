---
id: D068
name: d068-connection-capacity-budget
domain: database
type: entry
kind: rule
priority: situational
status: active
summary: "Set PostgreSQL connection limits and pool sizes using measured server resources and expected concurrency; avoid raising max_connections to hide leaks or saturation."
aliases:
  - "Connection capacity budget"
source:
  url: "https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices/references/conn-limits.md"
  license: "MIT"
---

# Connection capacity budget

Set PostgreSQL connection limits and pool sizes using measured server resources and expected concurrency; avoid raising max_connections to hide leaks or saturation.
