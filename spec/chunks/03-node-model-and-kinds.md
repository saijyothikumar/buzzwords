# Node Model & Kinds (§3)

[FOUNDATION.md](../FOUNDATION.md) (§3) · ← [Architecture & Layers](02-architecture-and-layers.md) · [Facets, Progressive Disclosure & Modes](04-facets-disclosure-and-modes.md) →

---

## §3. The node model

### 3.1 Every file is a node

A node is a Markdown file with YAML frontmatter. Folders carry broad
organisation; links carry the real graph. A node is discoverable by its index,
its slug, and links from related nodes.

### 3.2 Frontmatter

Minimum fields (for `type: entry`; `kind` is optional on non-entry nodes such
as `family`, `index`, `guide`, or `constraint`):

```yaml
---
name: concentric-radius
slug: concentric-radius
type: entry
kind: principle
priority: always
---
```

Recommended when the domain needs them:

```yaml
---
name: concentric-radius
slug: concentric-radius
type: entry
kind: principle
priority: always
domain: interface
applicability: mandatory
status: active
facets: { surface: [card, modal], quality: [craft] }
aliases: [nested radius]
related: [optical-centering, alpha-borders]
minimums: [focus-visible, reduced-motion]   # family nodes only
# Optional identity, provenance, conflict & disambiguation fields (§10, §17, §19):
# id: FV-01
# scope: "UI borders; not image masks"
# distinct_from: [other-slug]
# same_as: [merged-slug]                    # requires evidence & note
# conflicts: [conflicting-slug]             # see §19; resolve with kind: decision
# effect: "uniform nested corner gap"
# deprecated: false
# supersedes: old-slug
# source:                                   # required for imported entries (§17)
#   url: https://github.com/example/skill-name
#   license: MIT
#   author: original-author
#   fetched: 2025-01-15
#   commit: a1b2c3d4                        # optional if non-VCS web source
---
```

### 3.3 The closed lists, in machine-readable form

Standalone copy: [yaml/schema.yaml](../yaml/schema.yaml). It stays mirrored here
so `FOUNDATION.md` remains self-contained.

```yaml
types:
  - entrypoint
  - index
  - family
  - entry
  - constraint
  - guide
  - router
  - meta

kinds:
  - principle
  - pattern
  - antipattern
  - checklist
  - rule
  - decision
  - case
  - metric

priority:
  - always
  - situational
  - niche

applicability:
  - mandatory
  - recommended
  - optional
  - conditional
  - exception

status:
  - active
  - experimental
  - parked
  - deprecated

severity:
  - blocker
  - major
  - minor

# Optional starter relation labels for typed links (see §3.5)
relations:
  - related
  - depends-on
  - supersedes
  - distinct-from
  - same-as

# Domain-declared example only (omit or replace per domain; see §8.2)
fallback_classes: [F0, F1, F2, F3, F4, F5]
```

A new value requires a written reason in the meta file. Do not invent a new
type per file.

### 3.4 IDs

IDs are stable and permanent. Retired IDs are marked `deprecated: true` in
their home file; they are never deleted and never reused. The format is a short
family prefix plus a zero-padded number (`BT-01`, `SEC-003`). In small domains
(§2.1) the ID lives inside the family file; in split domains with per-entry
files (§20), the canonical ID lives in the entry's own frontmatter and the
family file displays a discovery table. The domain index may list IDs for
navigation but must not become a competing canonical registry that drifts.

### 3.5 Links

Internal links are standard relative Markdown links. Optional typed links may
be written as `relation [[slug]]`, for example `depends-on [[cache-invalidation]]`,
using values from `relations` in §3.3. Typed links are a convenience, not a
requirement. Backlinks are not maintained manually; discovery is forward from
index to family, family to entry, entry to `related`.

### 3.6 Node kinds: checklist, rule, decision, case

This is the answer to “checklists will not always work.” Do not create a
separate folder structure for rules. Use `kind` and the fields below. Put all
structured fields **inside** the YAML frontmatter block so standard parsers
can load every node uniformly; put prose rationale or examples in the Markdown
body below the closing `---`. The graph stays one graph.

**Checklist**

```yaml
---
name: form-review
slug: form-review
type: entry
kind: checklist
priority: always
applicability: conditional
status: active
items:
  - id: FR-01
    check: "validate on blur and clear on valid"
    severity: major
  - id: FR-02
    check: "every input has a visible focus state"
    severity: blocker
---
```

**Rule (if-then / production rule)**

```yaml
---
name: cache-invalidation-on-write
slug: cache-invalidation-on-write
type: entry
kind: rule
priority: always
applicability: conditional
status: active
when: "a write changes data that is cached"
then: "invalidate or update the cache entry before returning"
unless: "the cache is explicitly write-through and consistent"
scope: "application layer; not CDN"
related: [cache-aside, read-through]
---
```

**Decision (if this, this, this, then that, that, that)**

```yaml
---
name: consistency-choice
slug: consistency-choice
type: entry
kind: decision
priority: situational
applicability: conditional
status: active
if:
  - "the data is read far more than written"
  - "stale reads are acceptable for a bounded window"
then:
  - "prefer cache-aside with TTL"
  - "document the staleness window"
else:
  - "prefer read-through or strong consistency"
---
```

**Case (problem, context, solution, outcome)**

```yaml
---
name: n-plus-one-in-orm
slug: n-plus-one-in-orm
type: entry
kind: case
priority: situational
applicability: exception
status: active
problem: "list page loads one query per row"
context: "ORM lazy loading, small page size, high request rate"
solution: "eager load or batch fetch; add a query-count check"
outcome: "request query count becomes constant"
---
```

The rule, decision, and case nodes are still `type: entry`. They are reachable
from the same family files and the same routing. No second hierarchy is needed.

### 3.7 Single source of truth

Shared rules, fallback tables, priority definitions, and gates live once in the
constraints shelf. Item-specific flags live in the item’s own family node.
Index files list; they do not define. Family files list entries; they do not
redefine global gates.
