# Ingestion, Outliers & Conflicts (§17–§19)

[FOUNDATION.md](../FOUNDATION.md) (§17–§19) · ← [Research Basis, Worked Shape & Glossary](08-research-examples-and-glossary.md) · [Complete Worked Example](10-worked-example.md) →

---

## §17. Ingesting external knowledge

When pulling knowledge from open source skills, other repositories, standards,
or documentation. This is a separate workflow from authoring a node by hand.

### 17.1 Source record

Every imported node carries provenance. Not optional.

```yaml
source:
  url: https://github.com/example/skill-name
  license: MIT
  author: original-author
  fetched: 2025-01-15
  commit: a1b2c3d4   # optional when source has no VCS (e.g. web article)
```

The commit hash (or a dated snapshot) is what makes the node auditable later.
If the upstream changes, you can diff against what you imported.

### 17.2 Ingestion pipeline

1. **Collect** — record the source with URL, license, author, fetch date, and
   commit (if available). Do not proceed if the license is unclear.
2. **Extract** — read the source and list candidate concepts. Do not copy
   paragraphs verbatim; summarize the concept in your own words.
3. **Classify** — for each candidate, decide: new entry, duplicate of an
   existing entry (`same_as`), or near-duplicate (`distinct_from`). If you
   cannot decide, mark `status: experimental` and continue.
4. **Attribute** — set `source:` in frontmatter and add a line to the
   attributions section of the index or meta file. The license text is
   preserved once, not repeated per node.
5. **Probe** — route the new node through the domain’s probe cases before
   adding it to a family. A node that no probe can reach is parked, not added
   (§18).
6. **Merge** — one commit per source, not one commit per node. This keeps the
   diff auditable.

### 17.3 Batching

Do not import ten sources at once. Two or three at a time, until the
classification is stable. If you import ten, you will discover mid-way that
your facets are wrong and have to reclassify everything. Cap the first batch at
one source with more than ten concepts.

### 17.4 Language and license

Everything in the repository is in English. If the source is in another
language, translate the summary; keep the source-language name as an alias only
if it is a proper noun. Do not translate code identifiers. Preserve the license
text; do not copy copyrighted content verbatim, summarize and attribute.

### 17.5 What to do when the source conflicts with this spec

Follow the source for its own domain knowledge. Follow this spec for structure.
If the source’s organization suggests a better structure, note it in the meta
file and propose the change. Do not silently restructure mid-import.

---

## §18. Outliers, exceptions, and parking

Outliers are real and common. When importing from multiple sources, roughly one
in ten concepts will not fit an existing family, and forcing it into the closest
one is worse than leaving it parked. This is a documented outcome, not a design
failure.

### 18.1 Three legitimate placements

| Placement | Meaning | When |
|---|---|---|
| `applicability: exception` | A deliberate deviation from a rule | The node explicitly overrides a rule for a stated reason |
| `status: experimental` | A concept in the taxonomy but not yet validated | You know it belongs but are not sure where |
| `status: parked` | Captured but not integrated | No family fits and no probe routes it |

### 18.2 Parking mechanism

Parked nodes live in a `parking/` folder at the domain root, or in a
`## Parked` section of the domain entrypoint for small domains. Each parked
node is a full entry with frontmatter and `status: parked`. It is discoverable
by the index but is not routed by the routing guide.

### 18.3 Rules

- Do not force a node into a family it does not belong to.
- Do not create a `misc` family. `misc` is a smell that the taxonomy is wrong.
- If three or more parked nodes share a theme, that theme becomes a new family
  or a new facet.
- If a parked node stays parked for two review cycles, retire it (mark
  `deprecated: true` if an ID was assigned; never reuse the ID) or merge it
  (`same_as`).
- An `exception` node must link to the rule it deviates from in `related`.
- `status: experimental` is for nodes in a family whose placement is uncertain;
  `status: parked` is for nodes outside all families.

### 18.4 What is not an outlier

- An alias collision — that is §10, not §18.
- A domain-specific facet that does not match another domain’s facets — that is
  §4, not §18.
- A concept from a different domain that is mentioned but not owned by this
  domain — that is a cross-domain link, not an outlier.

---

## §19. Conflicts and contradictions

Importing from multiple sources guarantees contradictions. Two skills will
disagree about whether X is required, two standards will disagree about the
order of operations, two patterns will both claim to solve the same problem.
Contradictions are information, not errors.

### 19.1 Types of conflict

| Type | Example | Resolution |
|---|---|---|
| Linguistic (homonym) | “cache” means three different things | `distinct_from`, separate IDs, `scope` field |
| Near-duplicate | “rate limiting” and “throttling” | `same_as` with evidence, or keep with `distinct_from` and a note |
| Real contradiction | one source says validate on blur, another says validate on change | `kind: decision` node that explains context |
| Scope clash | one rule applies to the frontend, another to the backend, same name | `scope` field, keep both |
| Deprecation | one source is older than another | `supersedes` field, mark older `deprecated` |

### 19.2 Resolution precedence

When two rules genuinely contradict and no context resolves them:

1. **Domain-specific beats general.** A rule that names a context is more
   precise than a generic rule.
2. **Explicit scope beats implicit.** A rule that says where it applies beats a
   rule that does not.
3. **Documented reasoning beats assertion.** A rule with a source and reasoning
   beats a rule stated without justification.
4. **Safer option wins by default.** When ambiguous, prefer the more restrictive
   choice until context clarifies.
5. **Never silently drop one.** Mark both and link them.

### 19.3 Conflict declaration

```yaml
---
name: validate-on-change
slug: validate-on-change
type: entry
kind: rule
priority: always
applicability: conditional
status: active
conflicts: [validate-on-blur]
scope: "fields where the format is constrained and feedback is immediate"
---
```

Do not delete either node. A `kind: decision` node is the resolution:

```yaml
---
name: validation-timing-choice
slug: validation-timing-choice
type: entry
kind: decision
priority: situational
applicability: conditional
status: active
if:
  - "the field has a format constraint (email, date, phone)"
then:
  - "validate on change for format constraints"
  - "validate on blur for everything else"
else:
  - "validate on blur"
related: [validate-on-change, validate-on-blur]
---
```

### 19.4 Periodic reconciliation

A conflict is not resolved until a decision node exists. If a conflict is
flagged twice without resolution, it becomes a blocker for the next release.
This is the concrete answer to “very few taxonomies are ever revised” — the
conflict queue is the mechanism that forces revision.
