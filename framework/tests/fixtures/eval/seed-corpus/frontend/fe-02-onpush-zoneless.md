---
id: FE-02
slug: onpush-zoneless-notification
name: Notify change detection under OnPush and zoneless rendering
type: entry
kind: rule
domain: frontend
priority: always
applicability: conditional
status: active
summary: Under zoneless (Angular v21+ default) and OnPush (Angular v22 default), mutating plain fields in async callbacks leaves UI stale; update signals, replace object/array references, or call markForCheck().
aliases: [OnPush default, zoneless stale UI, ChangeDetectionStrategy.Eager, markForCheck]
signals: "view does not update until I click, data arrives but screen stays blank, array push does not render"
facets:
  technologies: [angular, typescript]
  concerns: [correctness, performance]
  intents: [implement, debug, review]
  artifacts: [component]
  environments: [browser]
when: Component runs zoneless or with OnPush and updates state asynchronously.
then: Store reactive state in signals, emit new references (never mutate arrays in place), or bridge third-party callbacks via markForCheck().
unless: Component explicitly opts into ChangeDetectionStrategy.Eager with Zone.js.
scope: Angular v21+ zoneless and v22+ OnPush-by-default apps (verify project package.json version first).
source:
  url: https://angular.dev/guide/zoneless
  license: CC-BY-4.0
  fetched: "2026-12-23"
---
Avoid blindly calling `detectChanges()` as a blanket escape hatch; fix the notification boundary instead. In `v22+`, legacy check-always behavior is `ChangeDetectionStrategy.Eager` (`Default` is deprecated).

Skill pointer: `angular/skills` (`angular-developer`), `alfredoperez/angular-best-practices`.
