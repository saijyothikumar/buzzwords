# Overview & Principles (§0–§1)

[FOUNDATION.md](../FOUNDATION.md) (§0–§1) · [Architecture & Layers](02-architecture-and-layers.md) →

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
