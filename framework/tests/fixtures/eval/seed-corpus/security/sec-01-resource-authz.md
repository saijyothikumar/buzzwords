---
id: SEC-01
slug: resource-level-authorization
name: Authorize every protected resource and operation at the trusted boundary
type: entry
kind: rule
domain: security
priority: always
applicability: mandatory
status: active
summary: Distinguish authentication (who) from authorization (allowed action on this resource/tenant); check permissions on the server/data boundary, never rely on hidden buttons or client guards alone.
aliases: [object-level authorization, BOLA, IDOR, tenant authorization, AuthZ]
signals: "user can see another customer's report, changing ID in URL shows other account, hidden button still callable"
facets:
  technologies: [http, rest, sql]
  concerns: [security, correctness]
  intents: [plan, implement, debug, review, test]
  artifacts: [api, report, service]
  environments: [server]
when: A request reads, aggregates, exports, or mutates a protected resource.
then: Enforce caller authorization for that exact resource, tenant, and operation at the trusted server/data boundary — filtering rows *before* computing aggregates.
unless: Resource is explicitly declared public by approved access policy.
source:
  url: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
  license: CC-BY-SA-4.0
  fetched: "2026-12-23"
---
Add a cross-tenant negative test confirming caller A receives 403/404 when requesting tenant B's report ID or export. Do not compute global aggregates and hide rows only in the UI.

Skill pointer: `OWASP/secure-agent-playbook`, `auth0/agent-skills` / `better-auth/skills`.
