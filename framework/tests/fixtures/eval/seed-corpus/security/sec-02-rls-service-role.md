---
id: SEC-02
slug: rls-and-service-role-bypass
name: Enforce Row-Level Security and guard privileged service-role bypasses
type: entry
kind: rule
domain: security
priority: always
applicability: conditional
status: active
summary: Apply RLS policies to every table holding tenant/customer data and treat service_role or SECURITY DEFINER functions as high-risk bypass paths requiring explicit tenant scoping and security_invoker views.
aliases: [Row-Level Security, RLS, service_role bypass, security_invoker, SECURITY DEFINER]
signals: "background job reads all tenants, embedded dashboard leaks other customers, Supabase service key exposes everything"
facets:
  technologies: [postgresql, supabase, sql]
  concerns: [security]
  intents: [plan, implement, review, test]
  artifacts: [schema, report, service]
  environments: [server]
related: ["security:SEC-01"]
when: Database stores multi-tenant or user-scoped records exposed via APIs, views, or BI tools.
then: Enable RLS on every tenant table, prefer WITH (security_invoker = true) on views, restrict service_role strictly to trusted server tasks with explicit tenant filters, and index policy predicate columns.
source:
  url: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
  license: CC-BY-SA-4.0
  fetched: "2026-12-23"
---
App-side `WHERE tenant_id = ?` alone is fragile; a single forgotten clause or exported BI model leaks data across tenants.

Skill pointer: `supabase/agent-skills`, `postgres-ai/postgresai`.
