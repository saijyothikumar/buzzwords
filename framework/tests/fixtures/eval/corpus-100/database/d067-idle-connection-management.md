---
id: D067
name: d067-idle-connection-management
domain: database
type: entry
kind: rule
priority: situational
status: active
summary: "When idle clients retain scarce PostgreSQL connections, configure suitable client/pool/server idle timeouts; coordinate them to avoid surprising active transactions or reconnection churn."
aliases:
  - "Idle connection management"
source:
  url: "https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices/references/conn-idle-timeout.md"
  license: "MIT"
---

# Idle connection management

When idle clients retain scarce PostgreSQL connections, configure suitable client/pool/server idle timeouts; coordinate them to avoid surprising active transactions or reconnection churn.
