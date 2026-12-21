# Knowledge Types & Edge Cases (§9–§10)

[FOUNDATION.md](../FOUNDATION.md) (§9–§10) · ← [Routing & Domain Adaptation](05-routing-and-adaptation.md) · [Soft Rules, Growth & Quality Gates](07-rules-growth-and-quality.md) →

---

## §9. Checklist, rule, and ontology in one graph

The research on expert systems separates a rule base, a fact base, and working
memory. A vector index finds candidates; a production engine, ontology engine,
constraint solver, or probabilistic engine works with formalized values. That
is a warning against assuming one representation is enough.

Use the lightest representation that matches the knowledge:

| Knowledge looks like | Use | Fields |
|---|---|---|
| a list of things to verify | `kind: checklist` | `items[].id`, `check`, `severity` |
| a stable dependency: if condition, then consequence | `kind: rule` | `when`, `then`, `unless`, `scope` |
| a branching choice with context | `kind: decision` | `if[]`, `then[]`, `else[]` |
| a past problem, context, solution, outcome | `kind: case` | `problem`, `context`, `solution`, `outcome` |
| a relationship that must hold | `kind: principle` plus `related` typed links | `related`, optional `relation` |
| a measurable property | `kind: metric` | `measure`, `target`, `window` |

Do not create a separate folder for rules. Do not force a checklist item into a
rule just to look formal. Do not create an ontology for a domain that only has
ten checklist items. Promote from checklist to rule when the condition is
stable, observable, and reused. Promote to decision when the answer depends on
context rather than a single condition.

**Why this matters for adaptation.** A motion domain is mostly checklist and
entry. A security domain is mostly rule and decision. An SDLC domain is mostly
phase checklist, decision, and case. The graph supports all three because
`kind` is a field, not a folder.

---

## §10. Edge cases and disambiguation

These are the cases that break naive keyword systems.

| Edge case | Example | Handling | Field |
|---|---|---|---|
| One concept, many names | “nested radius” and “concentric radius” | one canonical ID; aliases are discovery only | `aliases` |
| One name, many concepts | “cache” in browser, CDN, and application | separate IDs; explicit contrast | `distinct_from`, `scope` |
| Same observable output, different names | two patterns both produce a fade | keep separate IDs; group by observable effect | `effect` |
| Deprecated name still in use | old slug appears in an old prompt | mark deprecated; keep alias pointing to canonical | `deprecated: true`, `supersedes` |
| A node belongs to two families | a pattern that is both “button” and “gesture” | second family only if routing or checklist changes | `facets` |
| Alias collision | two concepts share an alias | alias must be removed from one; disambiguate in description | `aliases` |
| Near-duplicate names | “rate limiting” and “throttling” | either merge with `same_as` or keep with `distinct_from` and a note | `same_as`, `distinct_from` |
| A concept is an exception to a rule | an emergency override | `applicability: exception`; link to the rule | `applicability` |

**Rules.** Never auto-merge on string equality. `same_as` requires evidence and
a note. `distinct_from` is mandatory for homonyms. `effect` groups nodes that
produce the same observable result without collapsing their identities. `scope`
is mandatory when the name is overloaded. Alias resolution is a discovery aid,
not an identity decision.
