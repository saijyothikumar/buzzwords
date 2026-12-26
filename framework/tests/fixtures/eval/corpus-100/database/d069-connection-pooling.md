---
id: D069
name: d069-connection-pooling
domain: database
type: entry
kind: rule
priority: situational
status: active
summary: "When frequent application connections incur startup or memory overhead, use a bounded connection pool with suitable pooling semantics and capacity; account for session-specific state."
aliases:
  - "Connection pooling"
source:
  url: "https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices/references/conn-pooling.md"
  license: "MIT"
---

# Connection pooling

When frequent application connections incur startup or memory overhead, use a bounded connection pool with suitable pooling semantics and capacity; account for session-specific state.
