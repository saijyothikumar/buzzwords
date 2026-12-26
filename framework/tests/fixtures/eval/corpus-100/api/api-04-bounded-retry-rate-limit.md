---
id: API-04
slug: bounded-retry-rate-limit
name: Bounded retries with jitter and 429 vs 503 semantics
type: entry
kind: rule
domain: api
priority: situational
applicability: conditional
status: active
summary: Bound retries with exponential backoff and jitter; count retries against per-tenant rate limits, honor Retry-After, and distinguish 429 (quota) from 503 (capacity).
aliases: [exponential backoff, Retry-After, rate limit per tenant, 429 vs 503]
signals: "retry storm brings down API, shared office IP blocked unfairly, clients hammer server after timeout"
facets:
  technologies: [http, rest]
  concerns: [reliability, performance]
  intents: [plan, implement, debug, review]
  artifacts: [api, api-client, service]
  environments: [server, browser]
related: [API-02]
when: Calling remote services or enforcing API throttling.
then: Use bounded retries with backoff + jitter only for retry-safe operations, emit Retry-After, return 429 for quota exhaustion and 503 for overload, and key limits per tenant/principal rather than IP alone.
unless: Operation is non-idempotent without an Idempotency-Key (do not blindly auto-retry).
source:
  url: https://opentelemetry.io/docs/concepts/signals/
  license: Apache-2.0
  fetched: "2026-12-23"
---
Correlate retries using propagated request/trace IDs (`traceparent`) so observability separates retry amplification from organic traffic.

Skill pointer: `grafana/skills` (`grafana-k6`, OpenTelemetry).
