# Complete Worked Example (§20)

[FOUNDATION.md](../FOUNDATION.md) (§20) · ← [Ingestion, Outliers & Conflicts](09-ingestion-outliers-and-conflicts.md)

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
