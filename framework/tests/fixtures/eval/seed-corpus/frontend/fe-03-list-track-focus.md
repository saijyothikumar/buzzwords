---
id: FE-03
slug: list-track-and-focus-visibility
name: Stable list track keys and visible keyboard focus
type: entry
kind: checklist
domain: frontend
priority: situational
applicability: recommended
status: active
summary: Use stable unique keys in @for track to preserve DOM identity, scroll, and focus; keep keyboard focus visibly indicated per WCAG 2.2 SC 2.4.7.
aliases: [trackBy, "@for track", focus visible, WCAG 2.4.7]
signals: "list loses focus when refreshing, scroll jumps on filter, focus disappears when tabbing, rows flash on update"
facets:
  technologies: [angular, html, css]
  concerns: [accessibility, performance, ux]
  intents: [implement, review, test]
  artifacts: [component, table, report]
  environments: [browser]
items:
  - id: FE-03.1
    check: "@for track uses a stable unique entity ID (not array $index for reorderable/filtered rows)."
    severity: major
  - id: FE-03.2
    check: Interactive controls preserve a visible focus indicator (WCAG 2.2 SC 2.4.7) not obscured by sticky headers/footers (SC 2.4.11).
    severity: major
  - id: FE-03.3
    check: Very large tables (10k+ rows) virtualize rows/columns rather than dumping all DOM nodes.
    severity: minor
source:
  url: https://www.w3.org/WAI/WCAG22/Understanding/focus-visible
  license: W3C
  fetched: "2026-12-23"
---
Do not conflate CSS `:focus-visible` with WCAG 2.4.7 Focus Visible — the criterion requires *some* visible indicator whenever focus moves via keyboard.
