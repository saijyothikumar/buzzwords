# Research Basis, Worked Shape & Glossary (§14–§16)

[FOUNDATION.md](../FOUNDATION.md) (§14–§16) · ← [Soft Rules, Growth & Quality Gates](07-rules-growth-and-quality.md) · [Ingestion, Outliers & Conflicts](09-ingestion-outliers-and-conflicts.md) →

---

## §14. Research basis

*(Unverified bibliography carried over from source notes; confirm years, URLs,
DOIs, and exact figures before citing externally.)*

**Agent skills and progressive disclosure**
- Anthropic, *Equipping agents for the real world with Agent Skills* — three
  levels: metadata always loaded, body on relevance, references on demand.
- Agent Skills specification — `SKILL.md` format, frontmatter constraints,
  name and description rules.
- Google, *Developer’s Guide to Building ADK Agents with Skills* — around 100
  tokens per skill, roughly 90% baseline context reduction.
- Microsoft Learn, *Agent Skills* — advertise, load, read, execute.
- Vercel, *Agent Skills* — progressive disclosure as the npm moment for context.

**Classification and knowledge organization**
- Usman, Britto, Börstler, Mendes, *Taxonomies in software engineering: a
  systematic mapping study* — 270 studies; hierarchy 53%, faceted 39%; few
  taxonomies revised.
- Prieto-Diaz, *Implementing faceted classification for software reuse* —
  facets as independent dimensions and the limits of flat facet tuples.
- ACM Computing Classification System — polyhierarchical classification.
- SWEBOK and ontology efforts — domain concepts and typed relations.

**Markdown knowledge graphs**
- Knott, sage-wiki, myKG, SKGE, Multi-Layer Knowledge Atoms, Linked Markdown —
  plain Markdown plus YAML plus relative links, optional typed relations,
  evidence and confidence on edges, no database required.

**Rules, ontologies, and checklists**
- Expert-system literature separates a rule base, a fact base, and working
  memory. A vector index finds candidates; a production engine, ontology
  engine, constraint solver, or probabilistic engine works with formalized
  values. This supports one graph with `kind: checklist`, `kind: rule`,
  `kind: decision`, and `kind: case` rather than separate hierarchies.

**Hooks versus prompts**
- *Hooks for Enforcement vs Prompts for Guidance*: prompts are probabilistic
  and compliance degrades under task pressure; hooks are deterministic and
  run outside the context. Use hooks when compliance is non-negotiable, the
  rule is binary, the behavior has a strong opposing prior, and false
  positives are cheaper than non-compliance. Use prompts for judgment,
  context-dependent guidance, architecture, quality standards, and tone.

**SDLC structure**
- SDLC frameworks separate foundation, planning, design, build, test, deploy,
  and operate, with artifacts and gates per phase. Use these to define SDLC
  facets and to keep phase, artifact, and quality attribute separate.

---

## §15. Minimal worked shape (structural only)

```text
/
├── FOUNDATION.md              # this file
└── ROUTER.md                  # only when a second domain starts
```

When a domain is split:

```text
<domain>/
├── SKILL.md
├── index.md
├── content/family.md
├── constraints/priority.md
└── guides/{routing,selection-checklist,audit-checklist}.md
```

A family with minimums:

```yaml
---
name: interactive-controls
slug: interactive-controls
type: family
priority: always
minimums: [focus-visible, reduced-motion]
---
```

An entry:

```yaml
---
name: focus-visible
slug: focus-visible
type: entry
kind: principle
priority: always
related: [keyboard-path]
---
```

---

## §16. Glossary

- **Node** — one Markdown file with frontmatter.
- **Type** — structural role in the repository.
- **Kind** — reasoning role of an entry.
- **Family** — a cohesive file of entries, loaded as one unit.
- **Facet** — one independent classification dimension, declared per domain.
- **Gate** — a condition that must be true before an item applies.
- **Minimum** — an item that must accompany a family when it is used.
- **Fallback class** — what to do when the full behaviour is unavailable.
- **Severity** — issue urgency in checklists and audits (`blocker`, `major`, `minor`).
- **Relation** — typed edge label between two nodes (`depends-on`, `supersedes`, etc.).
- **Dormant** — no trigger matched; the domain is not loaded.
- **Parked** — captured entry with `status: parked` placed outside all families
  until a theme forms, it merges, or it retires (§18).
- **Provenance (`source`)** — origin metadata (`url`, `license`, `author`,
  `fetched`, optional `commit`) required on externally imported nodes (§17).
- **Conflict queue** — unresolved entries sharing `conflicts:` links awaiting a
  `kind: decision` resolution node (§19).
- **Probe case** — a manual routing test stored in a guide.
- **Effect** — the observable result of a pattern; used to group same-output
  nodes without collapsing their identities.
