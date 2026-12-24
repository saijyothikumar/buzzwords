---
id: FE-01
slug: signal-derived-state
name: Derive state with computed instead of effect syncing
type: entry
kind: antipattern
domain: frontend
priority: always
applicability: mandatory
status: active
summary: Derive dependent state synchronously with computed(); avoid using effect() to mirror one writable signal into another (which causes intermediate renders and NG0600 if computed() writes signals).
aliases: [derived state, computed purity, NG0600, signal graph]
signals: "state flickers on update, effect writes signal, NG0600 error, value out of sync with input"
facets:
  technologies: [angular, typescript]
  concerns: [correctness, maintainability]
  intents: [implement, debug, review]
  artifacts: [component, service]
  environments: [browser]
scope: Signal-based reactive UI state.
source:
  url: https://angular.dev/guide/signals
  license: CC-BY-4.0
  fetched: "2026-12-23"
---
Model source inputs as writable signals (or `input()`) and express every dependent value with `computed()`. Never mutate signals inside `computed()` (`NG0600`), and reserve `effect()` strictly for genuine external side effects (DOM APIs, logging, storage).

Skill pointer: `angular/skills` (`angular-developer`), `alfredoperez/angular-best-practices`.
