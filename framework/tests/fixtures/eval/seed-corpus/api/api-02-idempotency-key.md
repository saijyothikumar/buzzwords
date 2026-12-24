---
id: API-02
slug: idempotency-key-contract
name: Idempotency-Key derived from intent with payload conflict checks
type: entry
kind: rule
domain: api
priority: always
applicability: conditional
status: active
summary: Non-idempotent POST/PATCH operations need an intent-derived Idempotency-Key persisted server-side; reject same-key different-payload as a conflict and avoid caching transient upstream timeouts as permanent results.
aliases: [Idempotency-Key, idempotent retry, duplicate mutation protection]
signals: "retry created two records, double charge on timeout, duplicate submit creates duplicate order"
facets:
  technologies: [http, rest]
  concerns: [correctness, reliability]
  intents: [plan, implement, debug, review]
  artifacts: [api, service]
  environments: [server]
when: A mutating POST/PATCH endpoint or webhook consumer may be retried on network ambiguity.
then: Require an intent-stable Idempotency-Key, store outcome atomically with the side effect, and return a conflict error (e.g. 422/409) when the same key arrives with a different payload.
unless: Operation is naturally idempotent per RFC 9110 (GET/PUT/DELETE) and free of duplicate side effects.
source:
  url: https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
  license: IETF-Draft
  fetched: "2026-12-23"
---
Note: `Idempotency-Key` is currently an active IETF Internet-Draft (`draft-ietf-httpapi-idempotency-key-header-09`), not yet a finalized RFC. Never generate a fresh random UUID per retry attempt — derive the key from the user/business intent so retries actually deduplicate.
