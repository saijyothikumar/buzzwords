# Facets, Progressive Disclosure & Modes (§4–§6)

[FOUNDATION.md](../FOUNDATION.md) (§4–§6) · ← [Node Model & Kinds](03-node-model-and-kinds.md) · [Routing & Domain Adaptation](05-routing-and-adaptation.md) →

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
