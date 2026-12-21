# Soft Rules, Growth & Quality Gates (§11–§13)

[FOUNDATION.md](../FOUNDATION.md) (§11–§13) · ← [Knowledge Types & Edge Cases](06-knowledge-types-and-edge-cases.md) · [Research Basis, Worked Shape & Glossary](08-research-examples-and-glossary.md) →

---

## §11. Soft rules and hook promotion

Most of this spec is soft. Soft rules guide judgment; hooks enforce
deterministic, observable, binary behavior. Prompts request behavior; hooks
require it. Hooks run outside the model’s context and cannot be overruled. Use
a hook only when compliance is non-negotiable, the rule is binary, the behavior
has a strong opposing prior in training data, and false positives are cheaper
than non-compliance. Restraint rules also need external enforcement because
prose compliance drops when the rule asks the agent to stop.

### 11.1 Hookable later (deterministic and observable)

**Domain-neutral knowledge-base checks:**

- Broken relative link or unresolved ID reference.
- Missing required frontmatter fields or a value outside the closed lists.
- A family with `minimums` used without the listed IDs.
- A node with a fallback class but no matching fallback section.

**Illustrative UI/motion-domain examples (not universal rules):**

- Missing `prefers-reduced-motion` branch.
- Raw hex, raw radius, or raw shadow outside the token file.
- `transition: all` or `transition-all`.
- `outline: none` without `:focus-visible`.
- Entry transform with `scale(0)`.
- Animated layout properties (`width`, `height`, `top`, `left`, `margin`,
  `padding`).

### 11.2 Keep soft (judgment or context-dependent)

- One primary action per view.
- Descriptive button labels.
- Visual hierarchy and emphasis.
- Tone and communication style.
- Whether a pattern is appropriate for the context.
- Audit severity assignment.
- Whether a rule applies at all.
- Architectural guidance such as “prefer composition over inheritance.”
- Quality standards such as “write a test for a change to business logic.”

**Soft rules should not restrict the agent too much.** They should state the
default and the reason, and allow deviation with a recorded reason. Hooks
should be promoted only after the criteria in §11 are met and the rule has
been violated repeatedly in practice. Do not hook a judgment call.

---

## §12. Growth, maintenance, and thresholds

| Trigger | Add |
|---|---|
| A link or ID reference is broken twice | on-demand validation script |
| Inline priority markers become hard to filter | structured priority column |
| A second author or a second domain starts | schema and contributing note |
| Plain grep takes more than a few seconds | generated ID-to-file manifest |
| A domain exceeds roughly 500 entries | shard the family folder by first letter |
| A concept needs more than one parent and routing is ambiguous | compatibility note in the routing guide; only then consider a graph layer |
| The conflict queue has an unresolved item flagged twice | `kind: decision` node required before next release (§19.4) |
| A parked node has been parked for two review cycles | retire it (`deprecated: true` if ID assigned) or merge it (`same_as`) (§18.3) |

IDs are permanent. Slugs may change only with a redirect note in the index. The
version lives at the root entrypoint and root index only. Do not add a graph
database, a custom framework, a central registry, or a resolver early.

The knowledge base is reviewed on a cadence, not only on demand. A quarterly
pass scans for conflicts, parked nodes older than two cycles, and entries whose
upstream `source:` has changed. The conflict queue is what forces revision;
without it, the taxonomy stops evolving.

---

## §13. Quality gates for the knowledge base itself

New entry: has `name`, `slug`, `type`, `kind`, and `priority`; belongs to
exactly one family as canonical home; `related` links exist; priority is
justified in one sentence; fallback class, if any, is defined; carries
`source:` provenance if imported (§17); links to a `decision` node when a
recurring conflict is flagged (§19); does not redefine a global gate.

New family: has `name`, `slug`, `type: family`, and `priority`; entries are
cohesive; declares `minimums` if interactive or stateful; listed in the index
and routing guide; at least one probe exercises it.

New domain: facets are declared and not copied; priority semantics and fallback
classes are declared or explicitly none; root router has positive and negative
triggers; probes cover positive, overlap, gate rejection, and dormancy; the
entrypoint stays under the L2 budget.

Audit output: table has severity, ID, present, gate passed, fallback present,
finding; minimums were read from the family file; findings apply only to items
that are present or requested; no rewrite unless asked.
