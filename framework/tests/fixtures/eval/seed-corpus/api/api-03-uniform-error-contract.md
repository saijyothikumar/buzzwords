---
id: API-03
slug: uniform-error-contract
name: Uniform Problem Details error contract and deprecation headers
type: entry
kind: pattern
domain: api
priority: situational
applicability: recommended
status: active
summary: Return one consistent error envelope (e.g. RFC 9457 Problem Details with stable code, detail, field errors, requestId); announce breaking removals with RFC 9745 Deprecation and RFC 8594 Sunset headers.
aliases: [RFC 9457, problem details, error envelope, RFC 9745, RFC 8594]
signals: "client gets unclear failure, every endpoint returns different error format, existing clients break after API change"
facets:
  technologies: [http, rest, json]
  concerns: [maintainability, reliability, ux]
  intents: [plan, implement, review]
  artifacts: [api, api-client]
  environments: [server, browser]
source:
  url: https://www.rfc-editor.org/info/rfc9457
  license: IETF
  fetched: "2026-12-23"
---
Keep machine-readable error codes stable (part of the contract). Do not leak stack traces, SQL errors, or internal IDs in client error details. Remember: RFC 9457 and RFC 9745 (`Deprecation`) are Standards Track; RFC 8594 (`Sunset`) is Informational.
