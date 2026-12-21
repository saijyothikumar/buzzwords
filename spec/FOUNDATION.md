# ENGINEERING KNOWLEDGE SYSTEM — FOUNDATION SPEC v1.1 (normalized)
Status: foundation for a multi-domain engineering knowledge base
Audience: AI coding agents and human maintainers

**What this is.** One file that defines how an AI agent should organise,
load, route, and audit engineering reference knowledge. Copy this file into
a repository as `FOUNDATION.md`. It is the specification and the starting
content at the same time. Do not create domain files until the thresholds in
§12 are crossed.

**What changed in v1.1.** §9–§11 answer the checklist-versus-rules question,
edge cases, and soft-rule promotion. If the file ever becomes too large to
load at once, split by §2.2, not by section number.

**Normalization note.** Cleaned from raw multi-file export: outer wrapper
fences removed, line endings normalized to LF (UTF-8 no-BOM), layer count
aligned (`0`–`6` = seven layers), frontmatter delimiters and `slug` fields
standardized across `§3.2`/`§3.6`/`§15`/`§19.3`/`§20`, `severity`, `relations`,
and `parked` status added to the closed lists, `id`/`source`/`conflicts`
documented in `§3.2`, `fallback_classes` scoped as domain-declared, `§11.1`
split into UI-domain examples vs. KB-level checks, `§14` marked as unverified
source citations, and addendum `§17`–`§20` appended with its threshold and
cadence patch merged directly into `§12`.

---

## §0. How to read this file

| Task | Read |
|---|---|
| understand the project | §1 |
| decide whether to split files | §2 |
| add or edit a node | §3, §4, §13 |
| represent a checklist, rule, or decision | §3.6, §9 |
| handle duplicate names or same-output cases | §10 |
| promote a soft rule to a hook | §11 |
| add a domain | §2, §7, §8, §12, §13 |
| audit existing work | §6, §13 |
| check the research basis | §14 |
| check terminology | §16 |
| import external knowledge | §17 |
| handle outliers or park a node | §18 |
| resolve contradictions or conflicts | §19 |
| copy a complete worked example | §20 |

**Labels used throughout**

- **Priority:** `always`, `situational`, `niche`.
- **Applicability:** `mandatory`, `recommended`, `optional`, `conditional`,
  `exception`.
- **Status:** `active`, `experimental`, `parked`, `deprecated`.
- **Severity:** `blocker`, `major`, `minor` (used in `checklist` items and
  Audit output).
- **Type:** structural role in the repository (`entrypoint`, `index`, `family`,
  `entry`, `constraint`, `guide`, `router`, `meta`).
- **Kind:** reasoning role of an entry (`principle`, `pattern`, `antipattern`,
  `checklist`, `rule`, `decision`, `case`, `metric`).

Type answers “what role does this file play?” Kind answers “what kind of
reasoning does this node support?” A checklist item and a production rule can
both be `type: entry`; they differ in `kind`. That is how checklists, if-then
rules, and ontology-style relations coexist without a second folder tree.

---

## §1. The problem and why the shape follows

### 1.1 Knowledge is a graph, not a tree

Software concepts overlap. Caching belongs to performance, distributed
systems, and data consistency. Authentication belongs to security, system
design, and API design. A tree forces one parent and either hides the other
relationships or duplicates the concept. The field’s responses are faceted
classification, polyhierarchy, and ontologies or knowledge graphs with typed
relations. A systematic mapping of 270 software-engineering taxonomies found
hierarchy in 53% and faceted analysis in 39%, and very few are ever revised.
That last number is the warning: design for revision.

### 1.2 Agent context is scarce

Progressive disclosure is the industry answer. At startup an agent sees only a
short description per skill, around 100 tokens. When a task matches, it reads
the full instructions, with a standard recommendation under 5,000 tokens. It
then loads referenced files only when needed. Google reports roughly 90%
baseline context reduction with ten skills. Anthropic documents the same
three-stage pattern: discovery, activation, execution. Vercel describes skills
as the npm moment for context.

### 1.3 Eight principles

1. **Single source of truth.** Every fact has one canonical home; everything
   else links to it.
2. **Progressive disclosure.** Every level has an index; load the index before
   the content.
3. **Multi-facet routing.** Overlap is handled by routing and links, not by
   forcing one parent.
4. **Dormancy.** An irrelevant domain costs almost nothing.
5. **Select and Audit are different modes.** Picking a pattern is not the same
   as checking a build against requirements.
6. **Minimums apply only when an item is present or requested.** Otherwise
   Audit invents findings.
7. **Stable identity.** IDs never change and are never reused.
8. **Defer tooling until a threshold is crossed.** Plain Markdown and grep work
   for hundreds of entries.

**Adaptation rule.** The eight principles are domain-neutral. What changes
between domains is the facet set, the family boundaries, the meaning of
priority, and the fallback classes. Do not import one domain’s facets into
another.

---

## §2. Architecture and file map

Seven layers (`0`–`6`). Each answers one question. Do not merge layers that
answer different questions.

| Layer | Question | What lives here | When loaded |
|---|---|---|---|
| 0 Root router | Which domain? | domain list, triggers, negative triggers | always |
| 1 Domain entrypoint | What is this domain and how do I use it? | scope, facets, modes, loading rules | when routed |
| 2 Index | What exists and what are the conventions? | registry, naming, link rules | with the entrypoint |
| 3 Content shelf | What are the items? | family files (containing entries in small domains, or indexing per-entry files in split domains) | on demand, one or two |
| 4 Constraints shelf | What gates and defaults govern everything? | priority tiers, gates, fallback classes, shared minimums | on demand |
| 5 Guides shelf | How do I select or audit? | routing, selection checklist, audit checklist, probe cases | on demand |
| 6 Meta | How do I extend this safely? | schema, naming, contributing, deprecation | maintainers |

**Why this split.** Content says what exists. Constraints say whether and how.
Guides say when and in what order. If they are mixed, an agent cannot load one
without the others, and changing a gate forces changes to every family file.

### 2.1 Minimum viable form

Start with this single `FOUNDATION.md`. A domain can live inside this file as
sections until it has roughly 50 entries. At that point, split that domain
using §2.2. Do not split pre-emptively. The agent confusion caused by many
small files is real and is worse than one moderately large file early on.

### 2.2 Optional split shape

```text
/
├── ROUTER.md
├── FOUNDATION.md
├── <domain-a>/
│   ├── SKILL.md
│   ├── index.md
│   ├── content/
│   │   ├── family-one.md
│   │   └── family-two.md
│   ├── constraints/
│   │   ├── priority.md
│   │   └── shared-minimums.md
│   └── guides/
│       ├── routing.md
│       ├── selection-checklist.md
│       └── audit-checklist.md
├── <domain-b>/
└── meta/
    ├── schema.md
    └── contributing.md
```

The root router routes to domains. It does not define domain knowledge. Each
domain is self-contained. Cross-domain links are ordinary relative Markdown
links; no resolver is built.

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

Standalone copy: [yaml/schema.yaml](yaml/schema.yaml). It stays mirrored here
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

---

## §4. Facets and overlap

A facet is one independent dimension of classification. A domain can use
*surface*, *trigger*, and *technique*, or *phase*, *artifact*, and *quality
attribute*. Facets are declared in the domain entrypoint and are **not
inherited** from another domain.

Rules:

- Do not force a single category. A node may appear in more than one family if
  each family adds a distinct part of the behaviour.
- Add a second family only when the new family changes routing or the
  checklist. Duplicate listing for visibility is forbidden.
- Within a facet, categories are mutually exclusive. Across facets they are
  independent.
- When facets overlap in practice, write a short compatibility note in the
  routing guide. Do not build a resolver.

Do not build a universal ontology first. Ontology construction is expensive
and drifts. Start with the facets the domain actually uses.

---

## §5. Progressive disclosure contract

| Level | Visible | Budget | When |
|---|---|---|---|
| L1 | name + description per domain or skill | ~100 tokens each | always |
| L2 | domain entrypoint body | under 5,000 tokens recommended | when routed |
| L3 | index, family, entry, constraint, guide | read on demand | when needed |

A domain with ten skills should cost roughly 1,000 tokens at L1, not 10,000.
That is the entire point of the layer.

**Description is the trigger.** Write it as:

> What it does + when to use it, with realistic trigger phrases + what it is
> NOT for.

Rules: third person; maximum 1,024 characters; include three to five
intent-verb synonyms and the concrete output type; trigger on proper nouns and
tool names, not file extensions alone; do not use negation-only scoping.
Bad: “Helps with documents.” Good: “Extracts text and tables from PDF files;
use when the user mentions PDFs, forms, or document extraction; not for
reviewing existing documents.”

**Dormancy.** A domain is dormant when none of its triggers match. Dormancy is
decided by the root router. Triggers are proper nouns and tool names, task
verbs, and negative triggers. Negative triggers prevent over-routing more
reliably than positive triggers prevent under-routing.

**Never load** every family at once, the full content shelf for a routing
decision, a niche family without an explicit request, or the meta layer during
ordinary work.

---

## §6. Operating modes

### 6.1 Select

Input: a brief or request. Output: a short, justified list of candidate IDs,
each with why it matched and which gate it passed. Select must filter by
context, runtime, priority, and fallback availability; state explicitly when
no match fits; rank by `applicability` when the domain uses it; and never
return a candidate whose gate fails without saying so.

### 6.2 Audit

Input: work that already exists. Output:

```text
Severity | ID | Present? | Gate passed? | Fallback present? | Finding
```

Severity is `blocker`, `major`, or `minor`. Map each observed item to its
canonical ID. Check against global gates, per-family minimums, and required
fallbacks. Minimums apply only when the item is present or explicitly
requested. Do not invent findings for untouched work. Do not add unrequested
extras. Do not rewrite code unless asked.

### 6.3 Dormancy

If no trigger matches, do not load the domain and say so in one line. Do not
ask a clarifying question to force a load.

### 6.4 Per-family minimums

A family that describes interactive or stateful items declares `minimums` in
its frontmatter. The value lists IDs that must accompany any use of that
family. Audit reads the value from the same file it is auditing.

---

## §7. Routing

Root to domain to family to entry. Each step is optional. A user who names a
family skips to the family. A user who names an entry skips further.

For multi-domain systems, the root router maps task archetypes to a set of
domains, not to one domain.

| Archetype | Domains to consider |
|---|---|
| build a feature | stack domain, system design, security, testing |
| review a change | stack domain, security, testing, observability |
| audit security | security, system design, data |
| deploy | reliability, observability, security |
| debug | observability, stack domain |

Each routing guide contains manual probe cases: positive routing, cross-facet
overlap, gate rejection, and negative dormancy. Probes are cheaper than a test
harness and they catch the failure mode “the agent picked a family on name
match alone.”

---

## §8. Domain adaptation

### 8.1 Carries over unchanged

The node model and frontmatter; progressive disclosure and token budgets;
Select, Audit, and Dormancy; single source of truth; ID stability and
deprecation; the routing sequence.

### 8.2 Declared per domain

Facets; family boundaries; priority semantics; fallback classes (or none);
gates; minimums; probe cases. These are domain-specific and must not be copied
from another domain.

### 8.3 New-domain checklist

Write the domain entrypoint, then the index, then constraints, then guides with
probe cases, then add the domain to the root router with positive and negative
triggers, then add one family and one entry as a worked example, then run the
probes. Fix routing before adding content; routing failures are cheap to fix
before content exists.

### 8.4 Anti-patterns

Copying another domain’s facets because they worked; copying a fallback scale
into a domain that has no fallback; putting domain-specific minimums into the
global constraints shelf; creating a domain for a single family; letting the
root router contain domain knowledge.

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

---

## §20. Complete worked example

One family, multiple node kinds, end to end. This is what an agent should
imitate when a domain splits into per-entry files. Replace the domain, family,
and content with your own. *(Source URL and fetch date below are illustrative
placeholders.)*

### 20.1 The family file `content/form-validation.md`

```markdown
---
name: form-validation
slug: form-validation
type: family
kind: checklist
priority: always
applicability: conditional
status: active
domain: interface
minimums: [focus-visible, reduced-motion]
facets: { surface: [form], phase: [input], quality: [accessibility, ux] }
related: [input-states, error-display]
---

# Form validation

Entries for validating user input in forms. Applies to any surface with more
than one input field. Does not apply to single-field search.

| ID | Name | Kind | Priority |
|---|---|---|---|
| FV-01 | validate-on-blur | rule | always |
| FV-02 | clear-error-on-valid | rule | always |
| FV-03 | error-placement | principle | always |
| FV-04 | validation-timing-choice | decision | situational |
| FV-05 | form-review | checklist | always |
```

### 20.2 A rule node `content/validate-on-blur.md`

```yaml
---
name: validate-on-blur
slug: validate-on-blur
id: FV-01
type: entry
kind: rule
priority: always
applicability: mandatory
status: active
domain: interface
family: form-validation
when: "a user leaves a field and the value has changed"
then: "validate the field and show an error if invalid"
unless: "the field is empty and optional"
scope: "text inputs, selects, and date fields; not checkboxes"
conflicts: [validate-on-change]
related: [clear-error-on-valid, validation-timing-choice]
source:
  url: https://www.nngroup.com/articles/errors-forms-design-guidelines/
  license: proprietary
  author: Nielsen Norman Group
  fetched: 2025-01-15
---
```

### 20.3 A checklist node `content/form-review.md`

```yaml
---
name: form-review
slug: form-review
id: FV-05
type: entry
kind: checklist
priority: always
applicability: conditional
status: active
domain: interface
family: form-validation
items:
  - id: FV-05-01
    check: "every input validates on blur and clears on valid"
    severity: major
  - id: FV-05-02
    check: "focus-visible present on every input"
    severity: blocker
  - id: FV-05-03
    check: "errors appear at the field, not in a global banner"
    severity: major
  - id: FV-05-04
    check: "optional fields are marked when most fields are required"
    severity: minor
related: [validate-on-blur, clear-error-on-valid, error-placement]
---
```

### 20.4 What this demonstrates

- One family file with a table of IDs — the discovery surface.
- In split domains (§2.2), each entry is its own file — the canonical home; in
  small domains (§2.1), entries can stay inline inside the family file.
- `kind` distinguishes rule, principle, decision, and checklist — one graph,
  no separate folders.
- `source` records provenance — audit trail for imported content.
- `conflicts` and `related` are the graph edges.
- `minimums` on the family — Audit reads this from the same file.
- A probe case would route “validate a form” to this family, and “validate a
  search field” away from it (single-field exception in scope).
