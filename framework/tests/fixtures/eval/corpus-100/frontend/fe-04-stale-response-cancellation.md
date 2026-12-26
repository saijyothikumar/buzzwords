---
id: FE-04
slug: stale-response-cancellation
name: Cancel or ignore superseded in-flight read requests
type: entry
kind: pattern
domain: frontend
priority: always
applicability: conditional
status: active
summary: Cancel superseded requests on filter or route change (e.g. switchMap, AbortController, or httpResource) so slower earlier responses never overwrite newer view state.
aliases: [request cancellation, race condition, stale response handling, switchMap]
signals: "old results replace new filter, slower response overwrites newer data, wrong report after quick tab switch"
facets:
  technologies: [angular, rxjs, typescript]
  concerns: [correctness, reliability]
  intents: [implement, debug, review]
  artifacts: [api-client, report, component]
  environments: [browser]
related: [FE-05]
distinct_from: [FE-05]
scope: Superseding user-driven reads (search, filter, sort, pagination, route navigation).
source:
  url: https://angular.dev/guide/http-client
  license: CC-BY-4.0
  fetched: "2026-12-23"
---
Cancellation handles *obsolete* requests when inputs change; it is distinct from deduplication (sharing identical concurrent reads) and caching (reusing prior responses). Use `takeUntilDestroyed()` for manual subscriptions and verify `httpResource()` compatibility (stable in Angular v22, experimental in v19–v21).

Skill pointer: `bjoerge/rxjs-skills`, `angular/skills`.
