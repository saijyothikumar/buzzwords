---
id: DB-03
slug: connection-pooler-session-state
name: Avoid session-state leaks in transaction-mode connection pools
type: entry
kind: antipattern
domain: database
priority: situational
applicability: conditional
status: active
summary: Under PgBouncer transaction pooling, session-level SET commands, prepared statements, and temp tables persist across clients; use SET LOCAL inside transactions and bound pool size below max_connections.
aliases: [PgBouncer transaction pooling, session state leak, too many clients, prepared statement pooler]
signals: "connection pool exhausted, random tenant sees wrong timezone or plan, works locally fails behind pooler"
facets:
  technologies: [postgresql, pgbouncer]
  concerns: [reliability, security, performance]
  intents: [debug, review, plan]
  artifacts: [service, database]
  environments: [server]
source:
  url: https://www.postgresql.org/docs/current/sql-set.html
  license: PostgreSQL
  fetched: "2026-12-23"
---
Do not rely on `server_reset_query` in transaction mode — it does not run between transactions. Budget app pool × instances + admin connections safely under `max_connections`.

Skill pointer: `planetscale/database-skills`, `supabase/agent-skills`.
