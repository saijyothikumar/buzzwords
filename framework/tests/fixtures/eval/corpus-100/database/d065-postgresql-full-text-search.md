---
id: D065
name: d065-postgresql-full-text-search
domain: database
type: entry
kind: rule
priority: situational
status: active
summary: "When text search needs linguistic matching and ranking rather than substring semantics, use an appropriate tsvector/tsquery design and GIN index; test language configuration and actual query plans."
aliases:
  - "PostgreSQL full-text search"
source:
  url: "https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices/references/advanced-full-text-search.md"
  license: "MIT"
---

# PostgreSQL full-text search

When text search needs linguistic matching and ranking rather than substring semantics, use an appropriate tsvector/tsquery design and GIN index; test language configuration and actual query plans.
