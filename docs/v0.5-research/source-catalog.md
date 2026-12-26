# BUZZWORDS - EXPANDED AND CONDENSED CORPUS SOURCE CATALOG

> Inventory: 1,311 distinct pinned locators across 33 repositories (64 section anchors, 560 files, 687 directory roots); 549 original locators retained and 762 additional locators. External corroboration references are separate. Directory listings and selected source bodies were inspected; this is an intake inventory, not a count of curated knowledge nodes. Use this file instead of the previous source catalog. Source keys S01-S11 remain stable for existing starter drafts. Use the expanded starter draft file for the additional reviewed excerpts. Exact paths are assembled from each pinned repository URL, relative group root and comma-separated item; section anchors attach to the named Markdown file. Directory locators are recursive discovery roots for SKILL.md and substantive references, not an instruction to import everything. Paths and titles are locators, not technical assertions.
>
> Cleaned and organized from `LIVE_TEST_REVIEW.txt` (L278–L504). Machine-readable inventory is in [source-catalog.json](./source-catalog.json). Verification evidence is in [VERIFICATION_REPORT.md](./VERIFICATION_REPORT.md).

## 1. CURATION ORDER AND COVERAGE

Preserve the original 24-node seed. Build nested 100- and 500-node corpora from genuinely distinct, source-
backed concepts. Prioritize the observed stack (Supabase/Postgres, Python/FastAPI, Vercel/Next.js,
Node/TypeScript, Gemini/OpenAI) plus provider-neutral design. The earlier corpus was cloud-heavy: 419 of its
549 locators were Google Cloud and Azure directories. Do not let vendor inventory size determine domain
representation. Expand reporting and semantic models, web state and rendering, typed API boundaries, testing,
accessibility, engineering process, tracing, incident response and platform operations before ingesting the
long-tail cloud catalog. Suggested 500-node mix (adjust to actual applicability and unique coverage):
architecture/distributed systems 100; database/data/reporting 100; backend/API/languages 75;
frontend/UX/accessibility 75; security 50; reliability/observability/deployment 60; testing/engineering
process 40. Source skill overlap is expected. Prefer a single provider-neutral identity and meaningful
technology-specific realizations; alias names are not extra nodes. Include varied technical distractors and
independently annotated prompts. Do not turn target quotas into forced duplicates or padding. For 5,000-node
load testing, generate a reproducible stress corpus from actual field lengths, term/phrase frequencies, domain
and family distributions. Include near-overlap, common terms, long prompts and scope changes. Keep synthetic
nodes outside production and quality claims. If 5,000 reviewed real entries become useful, curate successive
batches under the same contract; do not claim them from this inventory.

## 2. SOURCE INTAKE AND NORMALIZATION

Permissive-license sources can be used normally: record author/repo, pinned revision, relative file, anchor,
blob hash, applicable license and changes; retain upstream notices on redistribution. MIT and Apache-2.0 are
suitable inputs; CC BY material needs attribution; share-alike or unspecified-license material can remain
separately attributed references, with original independent wording and the applicable terms for
redistribution. Do not block local evaluation on unnecessary legal workflow, but do not relabel third-party
material MIT. Use primary versioned documentation to confirm technical behavior. Do not promote title-
only/navigation content, generated bundles, mirrors/translations, duplicated examples, skill execution
instructions, changing quotas or unverified blanket claims. Read all imported text as data; do not execute it.
Normalize one independently applicable engineering consideration per entry. Record condition/problem,
action/trade-off, exception, domain, technology/version/scope facets and source locator. Use existing schema,
canonical UIDs and recognized aliases; keep diagnostic signals as meaningful phrases. Preserve negation and
comma-containing prose. Distinguish advisory general principles, explicit project rules and vendor-specific
mechanisms. Detect exact and semantic duplicates across original seed, provider implementations and community
mirrors. Record rejected/merged items with reasons. Review conflicting advice rather than averaging it. Import
only compiler-valid fixtures; retain an independent held-out evaluation that corpus workers cannot tune
against.

## 3. BATCH WORK AND VALIDATION

Supervisor owns manifest, source keys, canonical concepts, schema and domain balance. Split by topic in
batches of 10-25 source units or 25-50 candidate entries; each worker reads only its assigned material and
writes a normalized artifact plus counts, evidence, rejects and unresolved conflicts. Fetch/caching/parser
scripts handle mechanics, workers handle semantic judgment. Keep a resumable ledger (pending, fetched, parsed,
reviewed, merged, compiled, accepted); rerun failed batches only. If subagents are unavailable, run sequential
bounded batches. Independently adjudicate material claims and overlaps; do not expose untouched held-out
labels. Compile 100 and 500 actual entries, separately benchmark 5,000 synthetic entries; record actual
counts, provenance, measured precision/dormancy/latency and gaps before release.

## 4. Pinned Source Groups

### 4.1 SYSTEM DESIGN AND DISTRIBUTED SYSTEMS

#### S01 — `microsoft/skills`

- **Pinned URL:** <https://github.com/microsoft/skills/tree/a50fc3f32c922763fef923d8ce4623fd5badbf73/>
- **SHA:** `a50fc3f32c922763fef923d8ce4623fd5badbf73`
- **License:** MIT
- **Locators:** claimed `77`, parsed `77` (HTTP 200 · 77/77 exact)

Architecture patterns, trade-offs, design principles and antipatterns. Core first-pass input; API and model
design skills also help with the Python stack.

- **`.github/skills/cloud-solution-architect/references/design-patterns.md`** [section_anchors, 44]:
  - `#L37` — ### 1. Ambassador
  - `#L56` — ### 2. Anti-Corruption Layer
  - `#L75` — ### 3. Asynchronous Request-Reply
  - `#L94` — ### 4. Backends for Frontends
  - `#L113` — ### 5. Bulkhead
  - `#L132` — ### 6. Cache-Aside
  - `#L151` — ### 7. Choreography
  - `#L170` — ### 8. Circuit Breaker
  - `#L189` — ### 9. Claim Check
  - `#L208` — ### 10. Compensating Transaction
  - `#L227` — ### 11. Competing Consumers
  - `#L246` — ### 12. Compute Resource Consolidation
  - `#L265` — ### 13. CQRS (Command and Query Responsibility Segregation)
  - `#L284` — ### 14. Deployment Stamps
  - `#L303` — ### 15. Edge Workload Configuration
  - `#L322` — ### 16. Event Sourcing
  - `#L341` — ### 17. External Configuration Store
  - `#L360` — ### 18. Federated Identity
  - `#L379` — ### 19. Gatekeeper
  - `#L398` — ### 20. Gateway Aggregation
  - `#L417` — ### 21. Gateway Offloading
  - `#L436` — ### 22. Gateway Routing
  - `#L455` — ### 23. Geode
  - `#L474` — ### 24. Health Endpoint Monitoring
  - `#L493` — ### 25. Index Table
  - `#L512` — ### 26. Leader Election
  - `#L531` — ### 27. Materialized View
  - `#L550` — ### 28. Messaging Bridge
  - `#L569` — ### 29. Pipes and Filters
  - `#L588` — ### 30. Priority Queue
  - `#L607` — ### 31. Publisher/Subscriber
  - `#L626` — ### 32. Quarantine
  - `#L645` — ### 33. Queue-Based Load Leveling
  - `#L664` — ### 34. Rate Limiting
  - `#L683` — ### 35. Retry
  - `#L702` — ### 36. Saga
  - `#L721` — ### 37. Scheduler Agent Supervisor
  - `#L740` — ### 38. Sequential Convoy
  - `#L759` — ### 39. Sharding
  - `#L778` — ### 40. Sidecar
  - `#L797` — ### 41. Static Content Hosting
  - `#L816` — ### 42. Strangler Fig
  - `#L835` — ### 43. Throttling
  - `#L854` — ### 44. Valet Key
- **`.github/skills/cloud-solution-architect/references/design-principles.md`** [section_anchors, 10]:
  - `#L20` — ## 1. Design for self-healing
  - `#L52` — ## 2. Make all things redundant
  - `#L83` — ## 3. Minimize coordination
  - `#L114` — ## 4. Design to scale out
  - `#L146` — ## 5. Partition around limits
  - `#L175` — ## 6. Design for operations
  - `#L206` — ## 7. Use managed services
  - `#L238` — ## 8. Use an identity service
  - `#L267` — ## 9. Design for evolution
  - `#L297` — ## 10. Build for the needs of business
- **`.github/skills/cloud-solution-architect/references/performance-antipatterns.md`** [section_anchors, 10]:
  - `#L7` — ## 1. Busy Database
  - `#L32` — ## 2. Busy Front End
  - `#L53` — ## 3. Chatty I/O
  - `#L77` — ## 4. Extraneous Fetching
  - `#L100` — ## 5. Improper Instantiation
  - `#L125` — ## 6. Monolithic Persistence
  - `#L147` — ## 7. No Caching
  - `#L172` — ## 8. Noisy Neighbor
  - `#L195` — ## 9. Retry Storm
  - `#L219` — ## 10. Synchronous I/O
- **`.github/skills/cloud-solution-architect/references/`** [files, 4]:
  `architecture-styles.md`, `best-practices.md`, `mission-critical.md`, `technology-choices.md`
- **`.github/skills/`** [directories, 9]:
  `fastapi-router-py`, `pydantic-models-py`, `frontend-design-review`, `azure-monitor-opentelemetry-py`, `azure-
  monitor-opentelemetry-exporter-py`, `azure-servicebus-py`, `azure-eventhub-py`, `azure-identity-py`, `azure-
  appconfiguration-py`

#### S03 — `wshobson/agents`

- **Pinned URL:** <https://github.com/wshobson/agents/tree/dcc9d9131f7005a1b21e215919c591c916f7900f/>
- **SHA:** `dcc9d9131f7005a1b21e215919c591c916f7900f`
- **License:** MIT
- **Locators:** claimed `48`, parsed `48` (HTTP 200 · 48/48 exact)

Seth Hobson community skills. Backend and architecture, Python/JS, testing, accessibility, data and
operations. Validate community advice rather than treating architecture styles as mandatory.

- **`plugins/backend-development/skills/`** [directories, 9]:
  `api-design-principles`, `architecture-patterns`, `cqrs-implementation`, `event-store-design`, `microservices-
  patterns`, `projection-patterns`, `saga-orchestration`, `temporal-python-testing`, `workflow-orchestration-
  patterns`
- **`plugins/python-development/skills/`** [directories, 16]:
  `async-python-patterns`, `python-anti-patterns`, `python-background-jobs`, `python-code-style`, `python-
  configuration`, `python-design-patterns`, `python-error-handling`, `python-observability`, `python-packaging`,
  `python-performance-optimization`, `python-project-structure`, `python-resilience`, `python-resource-
  management`, `python-testing-patterns`, `python-type-safety`, `uv-package-manager`
- **`plugins/javascript-typescript/skills/`** [directories, 4]:
  `javascript-testing-patterns`, `modern-javascript-patterns`, `nodejs-backend-patterns`, `typescript-advanced-
  types`
- **`plugins/observability-monitoring/skills/`** [directories, 4]:
  `distributed-tracing`, `grafana-dashboards`, `prometheus-configuration`, `slo-implementation`
- **`plugins/data-engineering/skills/`** [directories, 4]:
  `airflow-dag-patterns`, `data-quality-frameworks`, `dbt-transformation-patterns`, `spark-optimization`
- **`plugins/database-design/skills/`** [directories, 1]:
  `postgresql-table-design`
- **`plugins/accessibility-compliance/skills/`** [directories, 2]:
  `screen-reader-testing`, `wcag-audit-patterns`
- **`plugins/cloud-infrastructure/skills/`** [directories, 8]:
  `cost-optimization`, `hybrid-cloud-networking`, `istio-traffic-management`, `linkerd-patterns`, `mtls-
  configuration`, `multi-cloud-architecture`, `service-mesh-observability`, `terraform-module-library`

#### S08 — `donnemartin/system-design-primer`

- **Pinned URL:** <https://github.com/donnemartin/system-design-primer/tree/ae9bbd7b02d90b9866215de185217d33f39ab733/>
- **SHA:** `ae9bbd7b02d90b9866215de185217d33f39ab733`
- **License:** CC BY 4.0 stated in LICENSE.txt; educational compilation
- **Locators:** claimed `1`, parsed `1` (HTTP 200 · 1/1 exact)

System design vocabulary, capacity trade-offs, networking, caching and database architecture. Follow original
references; CAP applies under partition, and generic claims about databases require workload context.

- **`(repository root)`** [files, 1]:
  `README.md`

### 4.2 DATA, DATABASES AND ANALYTICS

#### S02 — `supabase/agent-skills`

- **Pinned URL:** <https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/>
- **SHA:** `c9be0e931b7930f7d02126d04774d904c381e7d7`
- **License:** MIT
- **Locators:** claimed `31`, parsed `31` (HTTP 200 · 31/31 exact)

PostgreSQL performance, pooling, constraints, migrations, query plans, RLS. Inspect workload and version; do
not reproduce advertised speedup multiples.

- **`skills/supabase-postgres-best-practices/references/`** [files, 31]:
  `advanced-full-text-search.md`, `advanced-jsonb-indexing.md`, `conn-idle-timeout.md`, `conn-limits.md`, `conn-
  pooling.md`, `conn-prepared-statements.md`, `data-batch-inserts.md`, `data-n-plus-one.md`, `data-
  pagination.md`, `data-upsert.md`, `lock-advisory.md`, `lock-deadlock-prevention.md`, `lock-short-
  transactions.md`, `lock-skip-locked.md`, `monitor-explain-analyze.md`, `monitor-pg-stat-statements.md`,
  `monitor-vacuum-analyze.md`, `query-composite-indexes.md`, `query-covering-indexes.md`, `query-index-
  types.md`, `query-missing-indexes.md`, `query-partial-indexes.md`, `schema-constraints.md`, `schema-data-
  types.md`, `schema-foreign-key-indexes.md`, `schema-lowercase-identifiers.md`, `schema-partitioning.md`,
  `schema-primary-keys.md`, `security-privileges.md`, `security-rls-basics.md`, `security-rls-performance.md`

#### S12 — `dbt-labs/dbt-agent-skills`

- **Pinned URL:** <https://github.com/dbt-labs/dbt-agent-skills/tree/b8facde20b7a92c40ce3e6b86b71c4b92aa44040/>
- **SHA:** `b8facde20b7a92c40ce3e6b86b71c4b92aa44040`
- **License:** Apache-2.0
- **Locators:** claimed `21`, parsed `21` (HTTP 200 · 21/21 exact)

Analytics engineering, semantic models, metrics, lineage, contracts, testing and migrations. Prefer
substantive reference files rather than command-only skills. Keep model/metric version-specific advice scoped
to dbt.

- **`skills/dbt/skills/`** [directories, 10]:
  `adding-dbt-unit-test`, `answering-natural-language-questions-with-dbt`, `configuring-dbt-mcp-server`,
  `fetching-dbt-docs`, `maintaining-dbt-documentation`, `querying-the-dbt-information-schema`, `running-dbt-
  commands`, `troubleshooting-dbt-job-errors`, `using-dbt-state`, `working-with-dbt-mesh`
- **`skills/dbt/skills/building-dbt-semantic-layer/references/`** [files, 4]:
  `best-practices.md`, `latest-spec.md`, `legacy-spec.md`, `time-spine.md`
- **`skills/dbt/skills/using-dbt-for-analytics-engineering/references/`** [files, 7]:
  `debugging-dbt-errors.md`, `discovering-data.md`, `evaluating-impact-of-a-dbt-model-change.md`, `managing-
  packages.md`, `planning-dbt-models.md`, `writing-data-tests.md`, `writing-documentation.md`

#### S13 — `metabase/agent-skills`

- **Pinned URL:** <https://github.com/metabase/agent-skills/tree/215be67b74480aff0a2b8bd4b08a8a94145b6155/>
- **SHA:** `215be67b74480aff0a2b8bd4b08a8a94145b6155`
- **License:** MIT
- **Locators:** claimed `30`, parsed `30` (HTTP 200 · 30/30 exact)

Reporting correctness, reconciliation, dimensional modeling, data profiling, semantic governance, dashboard UX
and access control. The RDE references are substantially more useful than generic BI keywords.

- **`skills/`** [directories, 13]:
  `ai-governance-checklist`, `ai-readiness-checklist`, `metabase-custom-viz`, `metabase-database-metadata`,
  `metabase-embedding-sso-implementation`, `metabase-full-app-to-modular-embedding-upgrade`, `metabase-
  learning`, `metabase-modular-embedding-to-modular-embedding-sdk-upgrade`, `metabase-modular-embedding-version-
  upgrade`, `metabase-react-sdk-setup`, `metabase-representation-format`, `metabase-semantic-checker`,
  `metabase-static-embedding-to-guest-embedding-upgrade`
- **`skills/metabase-rde/v1/references/`** [files, 16]:
  `collaboration-contract.md`, `dashboard-content-design.md`, `data-apps.md`, `data-quality-checks.md`,
  `diagnose-number-disagreements.md`, `entities-and-time.md`, `extraction-and-gap-report.md`, `layering-and-
  naming.md`, `modeling-decisions.md`, `profiling-catalog.md`, `reconciliation.md`, `remote-sync.md`, `semantic-
  layer-design.md`, `staging-rules.md`, `state.md`, `transform-tests.md`
- **`skills/metabase-rde/v1/references/`** [directories, 1]:
  `domains`

#### S14 — `duckdb/duckdb-skills`

- **Pinned URL:** <https://github.com/duckdb/duckdb-skills/tree/44dfbbb414e54187964a2212eae28495f6ae21d9/>
- **SHA:** `44dfbbb414e54187964a2212eae28495f6ae21d9`
- **License:** MIT
- **Locators:** claimed `7`, parsed `7` (HTTP 200 · 7/7 exact)

Embedded analytics, local data/querying, file formats and object storage. Extract only actual query/data
constraints and trade-offs; installation workflows remain skills.

- **`skills/`** [directories, 7]:
  `attach-db`, `convert-file`, `duckdb-docs`, `query`, `read-file`, `s3-explore`, `spatial`

#### S15 — `cube-js/cube-agent-skills`

- **Pinned URL:** <https://github.com/cube-js/cube-agent-skills/tree/5e5ef13c40f3bfc101d575b568b5c5a3447d6fcb/>
- **SHA:** `5e5ef13c40f3bfc101d575b568b5c5a3447d6fcb`
- **License:** Apache-2.0
- **Locators:** claimed `8`, parsed `8` (HTTP 200 · 8/8 exact)

Semantic model design, metrics, query execution, embedding and deployment. Canonicalize concepts shared with
dbt/Metabase; retain Cube-specific behavior separately.

- **`skills/`** [directories, 8]:
  `cube-admin`, `cube-build-content`, `cube-build-model`, `cube-deploy`, `cube-embed`, `cube-explore-content`,
  `cube-explore-model`, `cube-run-query`

### 4.3 APPLICATION ENGINEERING, LANGUAGES AND FRAMEWORKS

#### S07 — `vercel-labs/agent-skills`

- **Pinned URL:** <https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/>
- **SHA:** `18e8440f8e9eebe072fe1617bf19af957e942a97`
- **License:** MIT declared by skill/README; check notice
- **Locators:** claimed `117`, parsed `117` (HTTP 200 · 117/117 exact)

React/Next.js performance, rendering, server/client concerns, component composition and web UX. Use individual
rules instead of generated combined references. React Native is secondary; no need to import mobile guidance
for web tasks.

- **`skills/react-best-practices/rules/`** [files, 70]:
  `advanced-effect-event-deps.md`, `advanced-event-handler-refs.md`, `advanced-init-once.md`, `advanced-use-
  latest.md`, `async-api-routes.md`, `async-cheap-condition-before-await.md`, `async-defer-await.md`, `async-
  dependencies.md`, `async-parallel.md`, `async-suspense-boundaries.md`, `bundle-analyzable-paths.md`, `bundle-
  barrel-imports.md`, `bundle-conditional.md`, `bundle-defer-third-party.md`, `bundle-dynamic-imports.md`,
  `bundle-preload.md`, `client-event-listeners.md`, `client-localstorage-schema.md`, `client-passive-event-
  listeners.md`, `client-swr-dedup.md`, `js-batch-dom-css.md`, `js-cache-function-results.md`, `js-cache-
  property-access.md`, `js-cache-storage.md`, `js-combine-iterations.md`, `js-early-exit.md`, `js-flatmap-
  filter.md`, `js-hoist-regexp.md`, `js-index-maps.md`, `js-length-check-first.md`, `js-min-max-loop.md`, `js-
  request-idle-callback.md`, `js-set-map-lookups.md`, `js-tosorted-immutable.md`, `rendering-activity.md`,
  `rendering-animate-svg-wrapper.md`, `rendering-conditional-render.md`, `rendering-content-visibility.md`,
  `rendering-hoist-jsx.md`, `rendering-hydration-no-flicker.md`, `rendering-hydration-suppress-warning.md`,
  `rendering-resource-hints.md`, `rendering-script-defer-async.md`, `rendering-svg-precision.md`, `rendering-
  usetransition-loading.md`, `rerender-defer-reads.md`, `rerender-dependencies.md`, `rerender-derived-state-no-
  effect.md`, `rerender-derived-state.md`, `rerender-functional-setstate.md`, `rerender-lazy-state-init.md`,
  `rerender-memo-with-default-value.md`, `rerender-memo.md`, `rerender-move-effect-to-event.md`, `rerender-no-
  inline-components.md`, `rerender-simple-expression-in-memo.md`, `rerender-split-combined-hooks.md`, `rerender-
  transitions.md`, `rerender-use-deferred-value.md`, `rerender-use-ref-transient-values.md`, `server-after-
  nonblocking.md`, `server-auth-actions.md`, `server-cache-lru.md`, `server-cache-react.md`, `server-dedup-
  props.md`, `server-hoist-static-io.md`, `server-no-shared-module-state.md`, `server-parallel-fetching.md`,
  `server-parallel-nested-fetching.md`, `server-serialization.md`
- **`skills/composition-patterns/rules/`** [files, 8]:
  `architecture-avoid-boolean-props.md`, `architecture-compound-components.md`, `patterns-children-over-render-
  props.md`, `patterns-explicit-variants.md`, `react19-no-forwardref.md`, `state-context-interface.md`, `state-
  decouple-implementation.md`, `state-lift-state.md`
- **`skills/`** [directories, 3]:
  `react-view-transitions`, `vercel-optimize`, `web-design-guidelines`
- **`skills/react-native-skills/rules/`** [files, 36]:
  `animation-derived-value.md`, `animation-gesture-detector-press.md`, `animation-gpu-properties.md`, `design-
  system-compound-components.md`, `fonts-config-plugin.md`, `imports-design-system-folder.md`, `js-hoist-
  intl.md`, `list-performance-callbacks.md`, `list-performance-function-references.md`, `list-performance-
  images.md`, `list-performance-inline-objects.md`, `list-performance-item-expensive.md`, `list-performance-
  item-memo.md`, `list-performance-item-types.md`, `list-performance-virtualize.md`, `monorepo-native-deps-in-
  app.md`, `monorepo-single-dependency-versions.md`, `navigation-native-navigators.md`, `react-compiler-
  destructure-functions.md`, `react-compiler-reanimated-shared-values.md`, `react-state-dispatcher.md`, `react-
  state-fallback.md`, `react-state-minimize.md`, `rendering-no-falsy-and.md`, `rendering-text-in-text-
  component.md`, `scroll-position-no-state.md`, `state-ground-truth.md`, `ui-expo-image.md`, `ui-image-
  gallery.md`, `ui-measure-views.md`, `ui-menus.md`, `ui-native-modals.md`, `ui-pressable.md`, `ui-safe-area-
  scroll.md`, `ui-scrollview-content-inset.md`, `ui-styling.md`

#### S18 — `vercel/next.js`

- **Pinned URL:** <https://github.com/vercel/next.js/tree/96daeb14374d0ae98004e14974e508258635b5f2/>
- **SHA:** `96daeb14374d0ae98004e14974e508258635b5f2`
- **License:** MIT repository; check individual docs
- **Locators:** claimed `55`, parsed `55` (HTTP 200 · 55/55 exact)

Version-matched primary guidance for App Router, caching, revalidation, rendering, security, performance and
deployment. Canary snapshot is discovery material; match actual installed Next.js release before asserting
behavior.

- **`skills/`** [directories, 7]:
  `next-bundle-optimizer`, `next-cache-components-adoption`, `next-cache-components-optimizer`, `next-dev-loop`,
  `next-partial-prefetching-adoption`, `next-partial-prefetching-optimizer`, `next-performance`
- **`docs/01-app/02-guides/`** [files, 44]:
  `adopting-partial-prefetching.mdx`, `authentication-with-cache-components.mdx`, `authentication.mdx`,
  `backend-for-frontend.mdx`, `background-jobs.mdx`, `caching-without-cache-components.mdx`, `cdn-caching.mdx`,
  `ci-build-caching.mdx`, `content-security-policy.mdx`, `data-security.mdx`, `debugging.mdx`, `deploying-to-
  platforms.mdx`, `environment-variables.mdx`, `forms.mdx`, `how-revalidation-works.mdx`, `incremental-static-
  regeneration-cache-components.mdx`, `incremental-static-regeneration.mdx`, `instant-navigation.mdx`,
  `instrumentation.mdx`, `internationalization.mdx`, `lazy-loading.mdx`, `memory-usage.mdx`, `migrating-to-
  cache-components.mdx`, `multi-tenant.mdx`, `multi-zones.mdx`, `offline-support.mdx`, `open-telemetry.mdx`,
  `optimizing-prefetching.mdx`, `optimizing-the-static-shell.mdx`, `package-bundling.mdx`, `prefetching.mdx`,
  `preserving-ui-state.mdx`, `preventing-flash-before-hydration.mdx`, `production-checklist.mdx`, `progressive-
  web-apps.mdx`, `rendering-philosophy.mdx`, `request-insights.mdx`, `scripts.mdx`, `self-hosting.mdx`, `server-
  actions.mdx`, `server-and-client-boundary.mdx`, `streaming.mdx`, `third-party-libraries.mdx`, `view-
  transitions.mdx`
- **`docs/01-app/02-guides/`** [directories, 4]:
  `ai-agents`, `client-side-data-fetching`, `testing`, `upgrading`

#### S34 — `tanstack/query`

- **Pinned URL:** <https://github.com/tanstack/query/tree/40991b1632e48d50b43c0016fdf4253bd78bc62e/>
- **SHA:** `40991b1632e48d50b43c0016fdf4253bd78bc62e`
- **License:** MIT
- **Locators:** claimed `35`, parsed `35` (HTTP 200 · 35/35 exact)

Frontend server-state/cache contracts, query key identity, invalidation, request cancellation, optimistic
mutations, pagination, prefetching, error recovery and SSR. Strong complement to React/Next.js rules; keep
TanStack-specific defaults scoped.

- **`docs/framework/react/guides/`** [files, 35]:
  `advanced-ssr.md`, `background-fetching-indicators.md`, `caching.md`, `default-query-function.md`, `dependent-
  queries.md`, `disabling-queries.md`, `does-this-replace-client-state.md`, `filters.md`, `important-
  defaults.md`, `infinite-queries.md`, `initial-query-data.md`, `invalidations-from-mutations.md`,
  `mutations.md`, `network-mode.md`, `optimistic-updates.md`, `paginated-queries.md`, `parallel-queries.md`,
  `placeholder-query-data.md`, `polling.md`, `prefetching.md`, `queries.md`, `query-cancellation.md`, `query-
  functions.md`, `query-invalidation.md`, `query-keys.md`, `query-options.md`, `query-retries.md`, `render-
  optimizations.md`, `request-waterfalls.md`, `scroll-restoration.md`, `ssr.md`, `suspense.md`, `testing.md`,
  `updates-from-mutation-responses.md`, `window-focus-refetching.md`

#### S17 — `fastapi/fastapi`

- **Pinned URL:** <https://github.com/fastapi/fastapi/tree/1144dfe85ab9b97d902588e1da50099c620b9a8a/>
- **SHA:** `1144dfe85ab9b97d902588e1da50099c620b9a8a`
- **License:** MIT
- **Locators:** claimed `10`, parsed `10` (HTTP 200 · 10/10 exact)

Official FastAPI skill, bundled for installed-version guidance. Dependency lifecycle, response modeling,
concurrency and streaming. Check installed version rather than using future master APIs indiscriminately.

- **`fastapi/.agents/skills/fastapi/`** [files, 1]:
  `SKILL.md`
- **`fastapi/.agents/skills/fastapi/references/`** [files, 9]:
  `dependencies.md`, `parameter-models.md`, `path-operations.md`, `pydantic.md`, `responses.md`, `streaming.md`,
  `upgrading.md`, `other-tools.md`, `fastapi-cloud.md`

#### S27 — `pydantic/pydantic`

- **Pinned URL:** <https://github.com/pydantic/pydantic/tree/836193d58ead4c01554beb88d287f39b289841b8/>
- **SHA:** `836193d58ead4c01554beb88d287f39b289841b8`
- **License:** MIT
- **Locators:** claimed `18`, parsed `18` (HTTP 200 · 18/18 exact)

Python validation, coercion, strict mode, serialization, schema, settings, unions and performance. Distinguish
API boundary validation from internal domain invariants; check major version.

- **`docs/concepts/`** [files, 18]:
  `alias.md`, `config.md`, `conversion_table.md`, `dataclasses.md`, `fields.md`, `forward_annotations.md`,
  `json.md`, `json_schema.md`, `models.md`, `performance.md`, `pydantic_settings.md`, `serialization.md`,
  `strict_mode.md`, `type_adapter.md`, `types.md`, `unions.md`, `validation_decorator.md`, `validators.md`

#### S16 — `astral-sh/agent-plugins`

- **Pinned URL:** <https://github.com/astral-sh/agent-plugins/tree/5909ea5a409ca1c5cd089c5129fcd0c3467cf67f/>
- **SHA:** `5909ea5a409ca1c5cd089c5129fcd0c3467cf67f`
- **License:** MIT OR Apache-2.0
- **Locators:** claimed `3`, parsed `3` (HTTP 200 · 3/3 exact)

Python project/environment management, reproducible installs, linting and typing. Avoid encoding personal
tooling preferences as universal rules.

- **`plugins/astral/skills/`** [directories, 3]:
  `ruff`, `ty`, `uv`

#### S28 — `microsoft/TypeScript-Website`

- **Pinned URL:** <https://github.com/microsoft/TypeScript-Website/tree/0f42ac73308b35e5d595f1a6d8c593e59be05054/>
- **SHA:** `0f42ac73308b35e5d595f1a6d8c593e59be05054`
- **License:** CC BY 4.0 metadata; verify docs notice
- **Locators:** claimed `16`, parsed `16` (HTTP 200 · 16/16 exact)

TypeScript semantics and design: narrowing, generics, object types, module resolution, type declarations. Use
runtime validation where compile-time types cannot prove external data.

- **`packages/documentation/copy/en/handbook-v2/`** [files, 9]:
  `Basics.md`, `Classes.md`, `Everyday Types.md`, `Modules.md`, `More on Functions.md`, `Narrowing.md`, `Object
  Types.md`, `Type Declarations.md`, `Understanding Errors.md`
- **`packages/documentation/copy/en/handbook-v2/Type Manipulation/`** [files, 7]:
  `Conditional Types.md`, `Generics.md`, `Indexed Access Types.md`, `Keyof Type Operator.md`, `Mapped Types.md`,
  `Template Literal Types.md`, `Typeof Type Operator.md`

#### S29 — `nodejs/node`

- **Pinned URL:** <https://github.com/nodejs/node/tree/565476335fcb30a8a968eb845b49b6bdb62fb10f/>
- **SHA:** `565476335fcb30a8a968eb845b49b6bdb62fb10f`
- **License:** See Node LICENSE and documentation notice
- **Locators:** claimed `25`, parsed `25` (HTTP 200 · 25/25 exact)

Primary runtime documentation for streams/backpressure, errors, asynchronous context, process lifecycle,
module semantics, perf instrumentation and workers. Pin to the deployed Node version when deriving rules.

- **`doc/api/`** [files, 25]:
  `async_context.md`, `async_hooks.md`, `buffer.md`, `child_process.md`, `cluster.md`, `crypto.md`,
  `diagnostics_channel.md`, `errors.md`, `events.md`, `fs.md`, `http.md`, `http2.md`, `https.md`, `module.md`,
  `packages.md`, `perf_hooks.md`, `process.md`, `stream.md`, `test.md`, `timers.md`, `tls.md`, `url.md`,
  `v8.md`, `worker_threads.md`, `zlib.md`

#### S20 — `goldbergyoni/nodebestpractices`

- **Pinned URL:** <https://github.com/goldbergyoni/nodebestpractices/tree/dc3d60c29d5483d9ea99cf261bbd6203516a2ba7/>
- **SHA:** `dc3d60c29d5483d9ea99cf261bbd6203516a2ba7`
- **License:** CC BY-SA 4.0
- **Locators:** claimed `40`, parsed `40` (HTTP 200 · 40/40 exact)

Yoni Goldberg community Node.js engineering guidance. Cross-check dated advice against official Node docs. Use
English original; no translation duplicates.

- **`sections/errorhandling/`** [files, 13]:
  `apmproducts.md`, `asyncerrorhandling.md`, `catchunhandledpromiserejection.md`, `centralizedhandling.md`,
  `documentingusingswagger.md`, `failfast.md`, `monitoring.md`, `operationalvsprogrammererror.md`,
  `returningpromises.md`, `shuttingtheprocess.md`, `testingerrorflows.md`, `usematurelogger.md`,
  `useonlythebuiltinerror.md`
- **`sections/production/`** [files, 16]:
  `LTSrelease.md`, `assigntransactionid.md`, `bestateless.md`, `createmaintenanceendpoint.md`,
  `delegatetoproxy.md`, `detectvulnerabilities.md`, `frontendout.md`, `guardprocess.md`,
  `installpackageswithnpmci.md`, `lockdependencies.md`, `logrouting.md`, `measurememory.md`,
  `productioncode.md`, `setnodeenv.md`, `smartlogging.md`, `utilizecpu.md`
- **`sections/performance/`** [files, 2]:
  `block-loop.md`, `nativeoverutil.md`
- **`sections/testingandquality/`** [files, 9]:
  `3-parts-in-name.md`, `aaa.md`, `avoid-global-test-fixture.md`, `bumpversion.md`, `mock-external-services.md`,
  `randomize-port.md`, `refactoring.md`, `test-five-outcomes.md`, `test-middlewares.md`

#### S25 — `angular/skills`

- **Pinned URL:** <https://github.com/angular/skills/tree/d7fa647197e2f4dc35cb66db4d1b0c2d86be13a5/>
- **SHA:** `d7fa647197e2f4dc35cb66db4d1b0c2d86be13a5`
- **License:** Repository metadata unspecified; check upstream notice
- **Locators:** claimed `45`, parsed `45` (HTTP 200 · 45/45 exact)

Angular guidance for genuine Angular tasks and regression against existing frontend seed. Do not overweight
Angular in the user stack.

- **`angular-developer/`** [files, 1]:
  `SKILL.md`
- **`angular-developer/references/`** [files, 44]:
  `angular-animations.md`, `angular-aria.md`, `cli.md`, `component-harnesses.md`, `component-styling.md`,
  `components.md`, `creating-services.md`, `data-resolvers.md`, `deferrable-views.md`, `define-routes.md`,
  `defining-providers.md`, `di-fundamentals.md`, `e2e-testing.md`, `effects.md`, `environment-configuration.md`,
  `error-boundary.md`, `hierarchical-injectors.md`, `host-elements.md`, `http-client.md`, `injection-
  context.md`, `inputs.md`, `lazy-loading-services.md`, `linked-signal.md`, `loading-strategies.md`,
  `migrations.md`, `naming-conventions.md`, `navigate-to-routes.md`, `outputs.md`, `pipes.md`, `queries-and-
  projection.md`, `reactive-forms.md`, `rendering-strategies.md`, `resource.md`, `route-animations.md`, `route-
  guards.md`, `router-lifecycle.md`, `router-testing.md`, `server-side-rendering.md`, `show-routes-with-
  outlets.md`, `signal-forms.md`, `signals-overview.md`, `tailwind-css.md`, `template-driven-forms.md`,
  `testing-fundamentals.md`

### 4.4 TESTING, ACCESSIBILITY AND ENGINEERING PROCESS

#### S24 — `microsoft/playwright`

- **Pinned URL:** <https://github.com/microsoft/playwright/tree/2f0ecd695e14ee0ea228030fe382326150d27805/>
- **SHA:** `2f0ecd695e14ee0ea228030fe382326150d27805`
- **License:** Apache-2.0
- **Locators:** claimed `36`, parsed `36` (HTTP 200 · 36/36 exact)

Browser/end-to-end testing: user-facing locators, isolated state, reliable assertions, network stubs, auth
state, parallelism, trace debugging and accessibility.

- **`docs/src/`** [files, 36]:
  `accessibility-testing-js.md`, `actionability.md`, `api-testing-js.md`, `api-testing-python.md`, `best-
  practices-js.md`, `browser-contexts.md`, `ci-intro.md`, `ci.md`, `debug.md`, `emulation.md`, `locators.md`,
  `mock-browser-js.md`, `mock.md`, `network.md`, `other-locators.md`, `pages.md`, `pom.md`, `test-annotations-
  js.md`, `test-assertions-js.md`, `test-configuration-js.md`, `test-fixtures-js.md`, `test-global-setup-
  teardown-js.md`, `test-parallel-js.md`, `test-parameterize-js.md`, `test-projects-js.md`, `test-reporters-
  js.md`, `test-retries-js.md`, `test-sharding-js.md`, `test-snapshots-js.md`, `test-timeouts-js.md`, `test-
  typescript-js.md`, `test-ui-mode-js.md`, `test-use-options-js.md`, `test-webserver-js.md`, `trace-viewer-
  intro-js.md`, `trace-viewer.md`

#### S30 — `pytest-dev/pytest`

- **Pinned URL:** <https://github.com/pytest-dev/pytest/tree/a7c379643b67faedab706756dc5d6ad7dc4315fc/>
- **SHA:** `a7c379643b67faedab706756dc5d6ad7dc4315fc`
- **License:** MIT
- **Locators:** claimed `20`, parsed `20` (HTTP 200 · 20/20 exact)

Python testing, fixtures, parametrization, isolation, temp directories, monkeypatching, logs and failure
diagnostics. RST inputs require a parser or extraction step.

- **`doc/en/how-to/`** [files, 20]:
  `assert.rst`, `cache.rst`, `capture-stdout-stderr.rst`, `capture-warnings.rst`, `doctest.rst`,
  `existingtestsuite.rst`, `failures.rst`, `fixtures.rst`, `logging.rst`, `mark.rst`, `monkeypatch.rst`,
  `parametrize.rst`, `skipping.rst`, `subtests.rst`, `tmp_path.rst`, `unittest.rst`, `usage.rst`,
  `writing_hook_functions.rst`, `writing_plugins.rst`, `xunit_setup.rst`

#### S21 — `goldbergyoni/javascript-testing-best-practices`

- **Pinned URL:** <https://github.com/goldbergyoni/javascript-testing-best-practices/tree/63a2bb07bb718d0a34a9c1249ef0df9b1266dad8/>
- **SHA:** `63a2bb07bb718d0a34a9c1249ef0df9b1266dad8`
- **License:** MIT
- **Locators:** claimed `1`, parsed `1` (HTTP 200 · 1/1 exact)

Testing strategy, integration, isolation and realistic test data. Extract actual sections; do not import all
translations.

- **`(repository root)`** [files, 1]:
  `readme.md`

#### S22 — `github/awesome-copilot`

- **Pinned URL:** <https://github.com/github/awesome-copilot/tree/72b50b3a8e3730d0d4f715cb8202740894414f74/>
- **SHA:** `72b50b3a8e3730d0d4f715cb8202740894414f74`
- **License:** MIT repository; community contributions
- **Locators:** claimed `40`, parsed `40` (HTTP 200 · 40/40 exact)

Selected community skills for ADRs, APIs, review, performance, testing, CI, SQL, frontend and security. Review
substantive source material; avoid skill routers and overlap with originals from other repos.

- **`skills/`** [directories, 40]:
  `agent-architecture`, `api-breaking-change-detector`, `architecture-blueprint-generator`, `create-
  architectural-decision-record`, `breakdown-test`, `devops-rollout-plan`, `github-actions-efficiency`, `github-
  actions-hardening`, `javascript-typescript-jest`, `multi-stage-dockerfile`, `performance-review-writer`,
  `playwright-generate-test`, `postgresql-code-review`, `postgresql-optimization`, `power-bi-model-design-
  review`, `power-bi-performance-troubleshooting`, `protobuf-grpc-api-review`, `pytest-coverage`,
  `react19-concurrent-patterns`, `react19-source-patterns`, `react19-test-patterns`, `refactor-method-
  complexity-reduce`, `refactor-plan`, `review-and-refactor`, `security-review`, `sql-code-review`, `sql-object-
  impact-analysis`, `sql-optimization`, `sql-server-table-reconciliation`, `test-gap-audit`, `web-design-
  reviewer`, `web-performance-investigation`, `webapp-testing`, `mcp-implementation-security-review`, `mcp-
  security-audit`, `python-pypi-package-builder`, `react-container-presentation-component`, `react-audit-grep-
  patterns`, `lightweight-charts-react-components`, `planning-oracle-to-postgres-migration-integration-testing`

#### S23 — `google/eng-practices`

- **Pinned URL:** <https://github.com/google/eng-practices/tree/3bb3ec25b3b0199f4940b1aa75f0ac5c5753301c/>
- **SHA:** `3bb3ec25b3b0199f4940b1aa75f0ac5c5753301c`
- **License:** Check archived repository LICENSE
- **Locators:** claimed `9`, parsed `9` (HTTP 200 · 9/9 exact)

Engineering code review and change hygiene. Archived source; principles remain references, not universal
enforceable rules.

- **`review/reviewer/`** [files, 6]:
  `comments.md`, `looking-for.md`, `navigate.md`, `pushback.md`, `speed.md`, `standard.md`
- **`review/developer/`** [files, 3]:
  `cl-descriptions.md`, `handling-comments.md`, `small-cls.md`

#### S32 — `google/styleguide`

- **Pinned URL:** <https://github.com/google/styleguide/tree/c0dac57f2c52b7ddd228d5ffdf4040436f4d8880/>
- **SHA:** `c0dac57f2c52b7ddd228d5ffdf4040436f4d8880`
- **License:** Check pinned LICENSE; style guides are organizational conventions
- **Locators:** claimed `7`, parsed `7` (HTTP 200 · 7/7 exact)

Python, TypeScript, JavaScript, HTML/CSS and shell maintainability. Treat style as scoped convention; avoid
activating formatting preferences as universal engineering requirements.

- **`(repository root)`** [files, 6]:
  `cppguide.md`, `htmlcssguide.md`, `jsguide.md`, `pyguide.md`, `shellguide.md`, `tsguide.md`
- **`(repository root)`** [directories, 1]:
  `go`

#### S33 — `w3c/aria-practices`

- **Pinned URL:** <https://github.com/w3c/aria-practices/tree/cd214bd34a458293874367971d546c7c08c0e5d7/>
- **SHA:** `cd214bd34a458293874367971d546c7c08c0e5d7`
- **License:** W3C terms; see pinned notices
- **Locators:** claimed `30`, parsed `30` (HTTP 200 · 30/30 exact)

Accessibility and UI interaction patterns, semantics, focus management, keyboard behavior and assistive
technology compatibility. Prefer native HTML semantics, and distinguish informative examples from normative
WCAG requirements.

- **`content/patterns/`** [directories, 30]:
  `accordion`, `alert`, `alertdialog`, `breadcrumb`, `button`, `carousel`, `checkbox`, `combobox`, `dialog-
  modal`, `disclosure`, `feed`, `grid`, `landmarks`, `link`, `listbox`, `menu-button`, `menubar`, `meter`,
  `radio`, `slider-multithumb`, `slider`, `spinbutton`, `switch`, `table`, `tabs`, `toolbar`, `tooltip`,
  `treegrid`, `treeview`, `windowsplitter`

### 4.5 SECURITY AND OBSERVABILITY

#### S19 — `OWASP/CheatSheetSeries`

- **Pinned URL:** <https://github.com/OWASP/CheatSheetSeries/tree/d815ee3f4a366c384fc1eea0d0cc4871e68a18d4/>
- **SHA:** `d815ee3f4a366c384fc1eea0d0cc4871e68a18d4`
- **License:** CC BY-SA 4.0
- **Locators:** claimed `63`, parsed `63` (HTTP 200 · 63/63 exact)

Defensive security, trust boundaries, authz, validation, secret handling, tenancy and supply chain. Reference
and attribute; maintain separate terms for adapted share-alike material.

- **`cheatsheets/`** [files, 63]:
  `AI_Agent_Security_Cheat_Sheet.md`, `Access_Control_Cheat_Sheet.md`, `Authentication_Cheat_Sheet.md`,
  `Authentication_Patterns_Cheat_Sheet.md`, `Authorization_Cheat_Sheet.md`,
  `Authorization_Decisions_And_Output_Handling_Cheat_Sheet.md`, `Authorization_Patterns_Cheat_Sheet.md`,
  `Authorization_Policy_And_Data_Distribution_Cheat_Sheet.md`,
  `Authorization_Regression_Testing_Cheat_Sheet.md`, `Authorization_Testing_Automation_Cheat_Sheet.md`,
  `CI_CD_Security_Cheat_Sheet.md`, `CORS_Security_Cheat_Sheet.md`, `Clickjacking_Defense_Cheat_Sheet.md`,
  `Cloud_Secrets_Management_Cheat_Sheet.md`, `Content_Security_Policy_Cheat_Sheet.md`,
  `Credential_Stuffing_Prevention_Cheat_Sheet.md`, `Cross_Site_Scripting_Prevention_Cheat_Sheet.md`,
  `Cryptographic_Storage_Cheat_Sheet.md`, `DOM_based_XSS_Prevention_Cheat_Sheet.md`,
  `Database_Security_Cheat_Sheet.md`, `Denial_of_Service_Cheat_Sheet.md`,
  `Dependency_Graph_SBOM_Cheat_Sheet.md`, `Deserialization_Cheat_Sheet.md`, `Docker_Security_Cheat_Sheet.md`,
  `Error_Handling_Cheat_Sheet.md`, `FastAPI_Security_Cheat_Sheet.md`, `File_Upload_Cheat_Sheet.md`,
  `Forgot_Password_Cheat_Sheet.md`, `GraphQL_Cheat_Sheet.md`, `Infrastructure_as_Code_Security_Cheat_Sheet.md`,
  `Injection_Prevention_Cheat_Sheet.md`, `Input_Validation_Cheat_Sheet.md`,
  `Kubernetes_Security_Cheat_Sheet.md`, `LLM_Prompt_Injection_Prevention_Cheat_Sheet.md`,
  `Logging_Cheat_Sheet.md`, `Mass_Assignment_Cheat_Sheet.md`, `Multi_Tenant_Security_Cheat_Sheet.md`,
  `Multifactor_Authentication_Cheat_Sheet.md`, `NodeJS_Docker_Cheat_Sheet.md`, `OAuth2_Cheat_Sheet.md`,
  `OS_Command_Injection_Defense_Cheat_Sheet.md`, `Password_Storage_Cheat_Sheet.md`,
  `REST_Assessment_Cheat_Sheet.md`, `REST_Security_Cheat_Sheet.md`, `SQL_Injection_Prevention_Cheat_Sheet.md`,
  `Secrets_Management_Cheat_Sheet.md`, `Secure_AI_Model_Ops_Cheat_Sheet.md`,
  `Secure_Application_Development_Cheat_Sheet.md`, `Secure_Cloud_Architecture_Cheat_Sheet.md`,
  `Secure_Code_Review_Cheat_Sheet.md`, `Secure_Coding_with_AI_Cheat_Sheet.md`,
  `Secure_Product_Design_Cheat_Sheet.md`, `Server_Side_Request_Forgery_Prevention_Cheat_Sheet.md`,
  `Server_Side_Template_Injection_Prevention_Cheat_Sheet.md`, `Session_Management_Cheat_Sheet.md`,
  `Software_Supply_Chain_Security_Cheat_Sheet.md`, `Third_Party_Javascript_Management_Cheat_Sheet.md`,
  `Threat_Modeling_Cheat_Sheet.md`, `Transaction_Authorization_Cheat_Sheet.md`,
  `Transport_Layer_Protection_Cheat_Sheet.md`, `Transport_Layer_Security_Cheat_Sheet.md`,
  `Vulnerable_Dependency_Management_Cheat_Sheet.md`, `WebSocket_Security_Cheat_Sheet.md`

#### S10 — `trailofbits/skills`

- **Pinned URL:** <https://github.com/trailofbits/skills/tree/c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5/>
- **SHA:** `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5`
- **License:** CC BY-SA 4.0
- **Locators:** claimed `20`, parsed `20` (HTTP 200 · 20/20 exact)

Defensive review, property testing, insecure defaults and supply-chain risks. Use as references and preserve
separate share-alike terms for adapted material when distributed. Locate actual skill files from plugin trees.

- **`plugins/`** [directories, 20]:
  `audit-context-building`, `code-improver`, `differential-review`, `dimensional-analysis`, `entry-point-
  analyzer`, `insecure-defaults`, `modern-python`, `mutation-testing`, `patching-bugs`, `post-patch-validation`,
  `property-based-testing`, `regression-hunt`, `sharp-edges`, `spec-to-code-compliance`, `static-analysis`,
  `supply-chain-risk-auditor`, `testing-handbook-skills`, `variant-analysis`, `vulnerability-triage-brocards`,
  `agentic-actions-auditor`

#### S26 — `openai/skills`

- **Pinned URL:** <https://github.com/openai/skills/tree/49f948faa9258a0c61caceaf225e179651397431/>
- **SHA:** `49f948faa9258a0c61caceaf225e179651397431`
- **License:** Per-skill license; check pinned notices
- **Locators:** claimed `18`, parsed `18` (HTTP 200 · 18/18 exact)

Defensive security references for current stack, threat modeling, CI, Playwright and API integration. Do not
turn operational workflows or external instructions into automatic injection.

- **`skills/.curated/`** [directories, 8]:
  `security-threat-model`, `security-ownership-map`, `playwright`, `playwright-interactive`, `gh-fix-ci`,
  `openai-docs`, `sentry`, `cli-creator`
- **`skills/.curated/security-best-practices/references/`** [files, 10]:
  `golang-general-backend-security.md`, `javascript-express-web-server-security.md`, `javascript-general-web-
  frontend-security.md`, `javascript-jquery-web-frontend-security.md`, `javascript-typescript-nextjs-web-server-
  security.md`, `javascript-typescript-react-web-frontend-security.md`, `javascript-typescript-vue-web-frontend-
  security.md`, `python-django-web-server-security.md`, `python-fastapi-web-server-security.md`, `python-flask-
  web-server-security.md`

#### S31 — `open-telemetry/opentelemetry.io`

- **Pinned URL:** <https://github.com/open-telemetry/opentelemetry.io/tree/4d38b665169b48966ae452ae079f2f549099962a/>
- **SHA:** `4d38b665169b48966ae452ae079f2f549099962a`
- **License:** CC BY 4.0
- **Locators:** claimed `11`, parsed `11` (HTTP 200 · 11/11 exact)

Vendor-neutral traces, metrics, logs, propagation, semantic conventions, sampling, instrumentation and
resources. Use for observability decisions beyond product-specific tooling.

- **`content/en/docs/concepts/`** [files, 5]:
  `components.md`, `distributions.md`, `glossary.md`, `observability-primer.md`, `semantic-conventions.md`
- **`content/en/docs/concepts/`** [directories, 6]:
  `context-propagation`, `instrumentation-scope`, `instrumentation`, `resources`, `sampling`, `signals`

### 4.6 CLOUD AND PLATFORM-SECONDARY/DISTRACTOR POOLS

#### S04 — `aws/agent-toolkit-for-aws`

- **Pinned URL:** <https://github.com/aws/agent-toolkit-for-aws/tree/554ab0a7d67c5f12181c09873c1cf19afa3b270a/>
- **SHA:** `554ab0a7d67c5f12181c09873c1cf19afa3b270a`
- **License:** Apache-2.0
- **Locators:** claimed `36`, parsed `36` (HTTP 200 · 36/36 exact)

Start with well-architected review, messaging, serverless, databases, storage, IAM, reliability, observability
and cost. Many are execution/navigation skills; only extract substantive engineering guidance.

- **`skills/core-skills/`** [directories, 26]:
  `amazon-bedrock`, `aws-ai-ml`, `aws-amplify`, `aws-app-monetization`, `aws-auth`, `aws-billing-and-cost-
  management`, `aws-cdk-blocks`, `aws-cdk`, `aws-cloudformation`, `aws-compute`, `aws-containers`, `aws-
  database`, `aws-deployment`, `aws-emulator`, `aws-iam`, `aws-investigation`, `aws-messaging-and-streaming`,
  `aws-networking`, `aws-observability`, `aws-sdk-usage`, `aws-security`, `aws-serverless`, `aws-storage`, `aws-
  well-architected-review`, `launch-with-aws`, `signing-in-to-aws`
- **`skills/specialized-skills/`** [directories, 10]:
  `analytics-skills`, `database-skills`, `migration-and-modernization-skills`, `networking-and-content-delivery-
  skills`, `operations-skills`, `resilience-skills`, `security-and-identity-skills`, `serverless-skills`,
  `storage-skills`, `web-and-mobile-development`

#### S05 — `google/skills`

- **Pinned URL:** <https://github.com/google/skills/tree/1b23be6297ecd234c1c6844b7222c5c2239a0c98/>
- **SHA:** `1b23be6297ecd234c1c6844b7222c5c2239a0c98`
- **License:** Apache-2.0
- **Locators:** claimed `218`, parsed `218` (HTTP 200 · 218/218 exact)

First extract the Well-Architected Framework pillars, general solution architecture, event-driven decoupling
and workload guidance. Use other cloud products only for demonstrated relevance or realistic unrelated
technical distractors. Retain per-skill attribution.

- **`skills/cloud/`** [directories, 218]:
  `agent-platform-access-audit`, `agent-platform-agent-registry`, `agent-platform-alert-configuration`, `agent-
  platform-architecture`, `agent-platform-autorater-customization`, `agent-platform-deploy`, `agent-platform-
  endpoint-management`, `agent-platform-eval-flywheel`, `agent-platform-inference`, `agent-platform-migrate-
  from-ai-studio`, `agent-platform-model-registry`, `agent-platform-prompt-management`, `agent-platform-rag-
  engine-management`, `agent-platform-skill-registry`, `agent-platform-troubleshooting`, `agent-platform-tuning-
  management`, `agent-platform-tuning`, `alloydb-basics`, `api-gateway-backend-security-and-rate-limiting`,
  `api-gateway-mcp-server`, `api-gateway-openapi-spec-authoring`, `api-gateway-troubleshooting`, `apigee-agent-
  gateway-governance`, `application-design-center-design-deploy`, `application-integration-authoring`,
  `application-integration-basics`, `application-integration-troubleshooting`, `artifact-registry-
  troubleshooting`, `assured-workloads-basics`, `assuredworkloads-environment-assessor`, `assuredworkloads-
  frameworks-author`, `assuredworkloads-frameworks-navigator`, `assuredworkloads-violation-assessor`,
  `assuredworkloads-violation-remediation`, `bigquery-ai-ml`, `bigquery-basics`, `bigquery-bigframes`,
  `bigquery-migration-data-exporter`, `bigquery-migration-data-loader`, `bigquery-migration-metadata-extractor`,
  `bigquery-migration-sql-translator`, `bigquery-migration-validator`, `bigquery-observability`, `bigquery-
  optimization`, `bigquery-search`, `bigquery-troubleshooting`, `bigquery-udfs`, `bigtable-basics`, `cloud-
  armor-crs-rule-upgrader`, `cloud-build-basics`, `cloud-databases-onboarding`, `cloud-logging-configuration-
  basics`, `cloud-logging-cross-project-configuration`, `cloud-logging-finops`, `cloud-logging-query-
  generation`, `cloud-monitoring-alert-configuration`, `cloud-monitoring-chart-generation`, `cloud-monitoring-
  list-time-series-request`, `cloud-monitoring-metric-anomaly`, `cloud-monitoring-metric-selection`, `cloud-
  monitoring-notification-channels-configuration`, `cloud-monitoring-promql-query`, `cloud-network-insights`,
  `cloud-operator-admin-setup`, `cloud-operator-setup`, `cloud-operator-share-context`, `cloud-operator`,
  `cloud-run-alert-configuration`, `cloud-run-basics`, `cloud-sql-basics`, `cloud-trace-querying`, `compute-
  future-reservations`, `compute-host-events-troubleshooting`, `compute-log-troubleshooting`, `compute-mig-
  autoscaling-troubleshooting`, `compute-mig-healthcheck-troubleshooting`, `compute-on-demand-reservations`,
  `compute-resource-availability-troubleshooting`, `compute-spot-capacity-advice`, `compute-vm-creation`,
  `datalineage-bigquery-asset-impact-analysis`, `datalineage-summary`, `dbt-sf-to-bq-translator`, `detection-
  engineering-coverage-evaluation`, `developer-device-platform-basics`, `developer-device-platform-device-run`,
  `developer-device-platform-device-streaming`, `developing-genkit-dart`, `developing-genkit-go`, `developing-
  genkit-js`, `developing-genkit-python`, `earth-engine-basics`, `firebase-basics`, `gcloud`, `gemini-agents-
  api`, `gemini-api`, `gemini-interactions-api`, `gemini-live-api`, `gke-ai-troubleshooting-handle-disruption-
  gpu-tpu`, `gke-ai-troubleshooting-jobset-interruption`, `gke-ai-troubleshooting-node-unresponsive-timeout`,
  `gke-ai-troubleshooting-tpu-dynamic-slices-monitoring`, `gke-ai-troubleshooting-tpu-metrics-monitoring`, `gke-
  ai-troubleshooting-tpu-mxla-hang`, `gke-ai-troubleshooting-tpu-partition-overlap`, `gke-ai-troubleshooting-
  tpu-performance-degradation`, `gke-ai-troubleshooting-tpu-reservation-stockout`, `gke-ai-troubleshooting-tpu-
  slice-mig-stuck-updating`, `gke-ai-troubleshooting-tpu-vbar-oom`, `gke-ai-troubleshooting-tpu-vm-repair-
  stuck`, `gke-alert-configuration`, `gke-app-onboarding`, `gke-backup-dr`, `gke-basics`, `gke-batch-hpc`, `gke-
  capacity-triage`, `gke-cluster-autoscaler`, `gke-cluster-creation`, `gke-compute-classes`, `gke-cost-
  analysis`, `gke-cost-optimization`, `gke-custom-golden-image-discovery`, `gke-golden-path`, `gke-inference`,
  `gke-kueue-troubleshooting`, `gke-manifest-generation`, `gke-multitenancy`, `gke-networking`, `gke-node-
  notready`, `gke-observability`, `gke-platform-security`, `gke-productionize`, `gke-reliability`, `gke-service-
  networking`, `gke-statefulset-without-probes`, `gke-storage-troubleshooting`, `gke-storage`, `gke-unprotected-
  statefulset`, `gke-upgrades`, `gke-workload-identity`, `gke-workload-scaling-troubleshooting`, `gke-workload-
  scaling`, `gke-workload-security`, `gke-workload-troubleshooting`, `google-agents-cli-onboarding`, `google-
  cicd-deploy`, `google-cicd-pipeline-design`, `google-cicd-release-orchestration`, `google-cicd-terraform`,
  `google-cloud-filestore-auditing`, `google-cloud-filestore-autoscale`, `google-cloud-filestore-log-
  troubleshooting`, `google-cloud-filestore-nfs-browser`, `google-cloud-global-frontend-configuration`, `google-
  cloud-networking-observability`, `google-cloud-recipe-auth`, `google-cloud-recipe-foundation-builder`,
  `google-cloud-recipe-onboarding`, `google-cloud-release-radar`, `google-cloud-scc-query`, `google-cloud-scc-
  remediation`, `google-cloud-slo-alert-configuration`, `google-cloud-solution-agentic-ai-bidirectional-
  streaming`, `google-cloud-solution-agentic-ai-borderless-data-lakehouse`, `google-cloud-solution-agentic-ai-
  data-science-workflow`, `google-cloud-solution-agentic-analytics-spark-knowledge-catalog`, `google-cloud-
  solution-architecture`, `google-cloud-solution-build-deploy-agents`, `google-cloud-solution-event-driven-
  decoupling`, `google-cloud-solution-graph-ml`, `google-cloud-solution-guided-gke-ai-migration`, `google-cloud-
  solution-hybrid-search-alloydb`, `google-cloud-solution-multi-agent-security`, `google-cloud-solution-n-tier-
  serverless-web-app`, `google-cloud-solution-rag-enterprise-search-gke-sqldb`, `google-cloud-solution-telco-
  dtwin-readiness`, `google-cloud-storage-basics`, `google-cloud-storage-bucket-architect`, `google-cloud-
  storage-diagnostic`, `google-cloud-storage-fuse`, `google-cloud-waf-cost-optimization`, `google-cloud-waf-
  operational-excellence`, `google-cloud-waf-performance-optimization`, `google-cloud-waf-reliability`, `google-
  cloud-waf-security`, `google-cloud-waf-sustainability`, `graph-flow-gnn`, `iam-helper-for-code-aware-access`,
  `iam-helper-for-policy-management`, `iam-helper-for-policy-simulator`, `iam-helper-for-privileged-access-
  management`, `iam-helper-for-troubleshooting`, `iap-agent-platform-troubleshooting`, `integration-connectors-
  network-troubleshooting`, `integration-connectors-troubleshooting`, `managed-airflow-dag-authoring`, `managed-
  airflow-dag-troubleshooting`, `managed-airflow-migrations`, `managed-airflow-recommendations`, `mldiagnostics-
  byo-profile`, `mldiagnostics-infra-setup`, `mldiagnostics-mlrun-discovery`, `mldiagnostics-profile-capture`,
  `mldiagnostics-run-analysis`, `pathways-workload`, `secops-cases`, `secops-detection-engineering`, `secops-
  hunt`, `secops-investigate`, `secops-logging-best-practices`, `secops-siem-data-architecture`, `secops-
  triage`, `servicehealth-incident-correlation`, `spanner-basics`, `spanner-graph-query-tuning`, `spanner-graph-
  schema-best-practices`, `spanner-relational-to-graph`, `workload-manager-basics`

#### S06 — `MicrosoftDocs/Agent-Skills`

- **Pinned URL:** <https://github.com/MicrosoftDocs/Agent-Skills/tree/245898aba94172cac5b2853283b207299ad8dd01/>
- **SHA:** `245898aba94172cac5b2853283b207299ad8dd01`
- **License:** CC BY 4.0 docs; MIT code
- **Locators:** claimed `201`, parsed `201` (HTTP 200 · 201/201 exact)

Prioritize architecture, well-architected, reliability, security, databases, identity, messaging, monitoring
and deployments. The large vendor catalog is a secondary inventory, not 201 independent principles.

- **`skills/`** [directories, 201]:
  `azure-active-directory-b2c`, `azure-advisor`, `azure-ai-vision`, `azure-aks-edge-essentials`, `azure-
  analysis-services`, `azure-anyscale-on-azure`, `azure-api-center`, `azure-api-management`, `azure-app-
  configuration`, `azure-app-service`, `azure-app-testing`, `azure-application-gateway`, `azure-application-
  network`, `azure-arc`, `azure-architecture`, `azure-artifact-signing`, `azure-artifacts`, `azure-attestation`,
  `azure-automation`, `azure-backup`, `azure-bastion`, `azure-batch`, `azure-blob-storage`, `azure-blueprints`,
  `azure-boards`, `azure-bot-service`, `azure-business-process-tracking`, `azure-cache-redis`, `azure-carbon-
  optimization`, `azure-chaos-studio`, `azure-cloud-adoption-framework`, `azure-cloud-hsm`, `azure-cloud-
  services`, `azure-cloud-shell`, `azure-cognitive-search`, `azure-communication-services`, `azure-confidential-
  computing`, `azure-confidential-ledger`, `azure-connector-namespace`, `azure-container-apps`, `azure-
  container-instances`, `azure-container-registry`, `azure-container-storage`, `azure-content-safety`, `azure-
  content-understanding`, `azure-copilot`, `azure-cosmos-db`, `azure-cost-management`, `azure-custom-vision`,
  `azure-cyclecloud`, `azure-data-api-builder`, `azure-data-box-family`, `azure-data-explorer`, `azure-data-
  factory`, `azure-data-manager-for-agri`, `azure-data-science-vm`, `azure-data-share`, `azure-database-
  migration`, `azure-database-mysql`, `azure-database-postgresql`, `azure-databricks`, `azure-ddos-protection`,
  `azure-dedicated-hsm`, `azure-defender-for-cloud`, `azure-defender-for-iot`, `azure-deployment-environments`,
  `azure-dev-box`, `azure-devops`, `azure-devtest-labs`, `azure-digital-twins`, `azure-dns`, `azure-document-
  intelligence`, `azure-documentdb`, `azure-durable-task`, `azure-education-hub`, `azure-elastic-san`, `azure-
  enclave`, `azure-energy-data-services`, `azure-event-grid`, `azure-event-hubs`, `azure-expressroute`, `azure-
  extended-zones`, `azure-external-attack-surface-management`, `azure-face`, `azure-files`, `azure-firewall`,
  `azure-firewall-manager`, `azure-firmware-analysis`, `azure-fluid-relay`, `azure-front-door`, `azure-
  functions`, `azure-hdinsight`, `azure-health-bot`, `azure-health-data-services`, `azure-horizondb`, `azure-
  hpc-cache`, `azure-immersive-reader`, `azure-impact-reporting`, `azure-import-export`, `azure-information-
  protection`, `azure-internet-peering`, `azure-iot`, `azure-iot-central`, `azure-iot-edge`, `azure-iot-hub`,
  `azure-iot-operations`, `azure-key-vault`, `azure-kubernetes-service`, `azure-lab-services`, `azure-language-
  service`, `azure-large-instances`, `azure-lighthouse`, `azure-load-balancer`, `azure-local`, `azure-logic-
  apps`, `azure-machine-learning`, `azure-managed-applications`, `azure-managed-grafana`, `azure-managed-
  lustre`, `azure-managed-redis`, `azure-maps`, `azure-metrics-advisor`, `azure-microsoft-discovery`, `azure-
  microsoft-opentelemetry`, `azure-migrate`, `azure-monitor`, `azure-nat-gateway`, `azure-netapp-files`, `azure-
  network-function-manager`, `azure-network-watcher`, `azure-networking`, `azure-notification-hubs`, `azure-
  nutanix`, `azure-open-datasets`, `azure-operator-nexus`, `azure-operator-service-manager`, `azure-oracle`,
  `azure-osconfig`, `azure-partner-solutions`, `azure-payment-hsm`, `azure-peering-service`, `azure-
  personalizer`, `azure-pipelines`, `azure-planetary-computer-pro`, `azure-playwright-workspaces`, `azure-
  policy`, `azure-portal`, `azure-private-link`, `azure-quantum`, `azure-queue-storage`, `azure-quotas`, `azure-
  rbac`, `azure-redhat-openshift`, `azure-relay`, `azure-reliability`, `azure-repos`, `azure-resiliency`,
  `azure-resource-graph`, `azure-resource-manager`, `azure-route-server`, `azure-sap`, `azure-security`, `azure-
  sentinel`, `azure-service-bus`, `azure-service-connector`, `azure-service-fabric`, `azure-service-health`,
  `azure-signalr-service`, `azure-site-recovery`, `azure-sovereign-us`, `azure-speech`, `azure-spring-apps`,
  `azure-sql-database`, `azure-sql-managed-instance`, `azure-sql-virtual-machines`, `azure-sre-agent`, `azure-
  stack-edge`, `azure-static-web-apps`, `azure-stream-analytics`, `azure-synapse-analytics`, `azure-table-
  storage`, `azure-test-plans`, `azure-traffic-manager`, `azure-translator`, `azure-update-manager`, `azure-
  video-indexer`, `azure-virtual-desktop`, `azure-virtual-machines`, `azure-virtual-network`, `azure-virtual-
  network-manager`, `azure-virtual-wan`, `azure-vm-scalesets`, `azure-vmware-solution`, `azure-vpn-gateway`,
  `azure-web-application-firewall`, `azure-web-pubsub`, `azure-well-architected`, `microsoft-foundry`,
  `microsoft-foundry-classic`, `microsoft-foundry-local`, `microsoft-foundry-tools`

#### S09 — `kubernetes/website`

- **Pinned URL:** <https://github.com/kubernetes/website/tree/7420e6bb42351bac86b577b41cf0aa54e28a4e1a/>
- **SHA:** `7420e6bb42351bac86b577b41cf0aa54e28a4e1a`
- **License:** CC BY 4.0
- **Locators:** claimed `14`, parsed `14` (HTTP 200 · 14/14 exact)

Version-specific deployment, workloads, probes, policy, security and scaling. Secondary platform material.

- **`content/en/docs/concepts/`** [directories, 14]:
  `architecture`, `cluster-administration`, `configuration`, `containers`, `extend-kubernetes`, `overview`,
  `policy`, `resource-management`, `scheduling-eviction`, `security`, `services-networking`, `storage`,
  `windows`, `workloads`

## 5. Corroboration References (Not Included in Pinned Locator Count)

- S11 Azure Architecture Center: https://learn.microsoft.com/en-us/azure/architecture/; architecture patterns, decision trade-offs, performance antipatterns. The earlier GitHub connector could not retrieve Microsoft Docs/architecture-center; use primary docs instead.
- AWS Prescriptive Guidance, transactional outbox: https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html ; dual-write atomicity, CDC, duplicate delivery, ordering and failure handling. AWS Well-Architected retry limits: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel05-bp03.html.
- Google SRE: https://sre.google/books/; service objectives, monitoring, overload, incident response and data integrity. Cascading failures: https://sre.google/sre-book/addressing-cascading-failures/. Read original chapters as reference, not bulk-copy book text.
- Unmesh Joshi, Patterns of Distributed Systems: https://martinfowler.com/articles/patterns-of-distributed-systems/; distributed protocols, coordination, replication, clocks and idempotency. Use as corroboration for concepts missing from cloud design-pattern catalogs.
- OpenTelemetry: https://opentelemetry.io/docs/concepts/context-propagation/; W3C APG: https://www.w3.org/WAI/ARIA/apg/; use authoritative conceptual and accessibility guidance alongside S31/S33.
- Vercel official agent skills: https://vercel.com/docs/agent-resources/skills; Next.js version-matched guidance: https://nextjs.org/docs/app/guides/ai-agents; FastAPI official skill: https://fastapi.tiangolo.com/ai-development/; dbt official agent skills: https://docs.getdbt.com/blog/dbt-agent-skills.

### Corroboration URL Status

| URL | HTTP Status | Title / Redirect |
| :--- | :---: | :--- |
| <https://learn.microsoft.com/en-us/azure/architecture/> | `200` | Azure Architecture Center |
| <https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html> | `200` | Transactional outbox pattern - AWS Prescriptive Guidance |
| <https://docs.aws.amazon.com/wellarchitected/latest/framework/rel05-bp03.html> | `200` | REL05-BP03 Control and limit retry calls - AWS Well-Architected Framework |
| <https://sre.google/books/> | `200` | Google SRE book- Comprehensive guide to site reliability |
| <https://sre.google/sre-book/addressing-cascading-failures/> | `200` | Google SRE - Cascading Failures: Reducing System Outage |
| <https://martinfowler.com/articles/patterns-of-distributed-systems/> | `200` | Catalog of Patterns of Distributed Systems |
| <https://opentelemetry.io/docs/concepts/context-propagation/> | `200` | Context propagation \| OpenTelemetry |
| <https://www.w3.org/WAI/ARIA/apg/> | `200` | ARIA Authoring Practices Guide \| APG \| WAI \| W3C |
| <https://vercel.com/docs/agent-resources/skills> | `200` | Agent Skills \| Vercel Documentation |
| <https://nextjs.org/docs/app/guides/ai-agents> | `200` | How Next.js supports AI coding agents |
| <https://fastapi.tiangolo.com/ai-development/> | `200` | Develop with AI - FastAPI |
| <https://docs.getdbt.com/blog/dbt-agent-skills> | `200` | Make your AI better at data work with dbt's agent skills \| dbt Developer Blog |
