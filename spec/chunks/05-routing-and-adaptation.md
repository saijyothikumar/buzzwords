# Routing & Domain Adaptation (§7–§8)

[FOUNDATION.md](../FOUNDATION.md) (§7–§8) · ← [Facets, Progressive Disclosure & Modes](04-facets-disclosure-and-modes.md) · [Knowledge Types & Edge Cases](06-knowledge-types-and-edge-cases.md) →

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
