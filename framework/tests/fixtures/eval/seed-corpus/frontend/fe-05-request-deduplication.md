---
id: FE-05
slug: request-deduplication
name: Deduplicate equivalent concurrent read requests
type: entry
kind: pattern
domain: frontend
priority: situational
applicability: conditional
status: active
summary: Coalesce identical concurrent safe read requests (matching URL, params, auth/tenant scope) without conflating deduplication with long-lived response caching or cancellation.
aliases: [request coalescing, in-flight request sharing, duplicate GET]
signals: "same endpoint called twice, duplicate network requests on page load, redundant API calls"
facets:
  technologies: [angular, rxjs, typescript]
  concerns: [performance, reliability]
  intents: [implement, debug, review]
  artifacts: [api-client, report]
  environments: [browser, server]
related: [FE-04]
distinct_from: [FE-04]
scope: Equivalent idempotent read requests with matching authorization and tenant keys.
source:
  url: https://angular.dev/guide/http-client
  license: CC-BY-4.0
  fetched: "2026-12-23"
---
Confirm duplicate calls actually execute the same query before coalescing. Never share responses across users/tenants, and ensure errors/cancellations clear the in-flight entry cleanly so future retries succeed.
