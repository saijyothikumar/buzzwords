# Architecture & Layers (§2)

[FOUNDATION.md](../FOUNDATION.md) (§2) · ← [Overview & Principles](01-overview-and-principles.md) · [Node Model & Kinds](03-node-model-and-kinds.md) →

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
