---
name: interactive-buttons
slug: interactive-buttons
type: family
domain: motion
aliases: [cta motion, button feel]
tags: [interactive, ui]
facets:
  surface: [button]
minimums: [BT-01]
---

# Interactive Buttons

| Pattern ID | Name | Kind | Priority | Fallback | Summary | Custom Note |
|---|---|---|---|---|---|---|
| BT-01 | reduced-motion-branch | rule | A | F0 | Respect prefers-reduced-motion on every animated control | fixture-keep |
| BT-02 | tactile-press-scale | pattern | always | F2 | Subtle scale(0.97) press feedback within 120ms ease-out | snappy |
| BT-03 | magnetic-cursor-pull | pattern | N | F5 | Cursor-reactive spring pull for hero CTA buttons | hero-only |

- `BT-04` — Focus ring stays visible on keyboard navigation; always; F0.
