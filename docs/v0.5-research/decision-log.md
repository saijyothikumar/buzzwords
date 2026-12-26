# Buzzwords v0.5 Decision Log

Owner decisions and trade-off approvals (kept separate from prompts and held-out benchmark labels).

| Date | Gate | Decision | Options Considered | Outcome | Impact / Notes |
| :--- | :---: | :--- | :--- | :--- | :--- |
| 2026-12-25 | Plan | v0.5 roadmap & anti-drift loop approved | Ship v0.4.1 band-aid vs. M0–M5 benchmarked overhaul | Approved M0–M5 + parallel corpus workstream | `v0.4.0` (`3472768`) frozen as control |
| 2026-12-25 | M0/M2 | Ranking engine winner (`A` / `B` / `C`) | `A` control vs. `B` native IDF vs. `C` native BM25F | **Selected `C` (native BM25F)**, kept `A` as `strategy: "legacy"` rollback | `seedTuning`: `11/11` recall, `0.9809` nDCG, `0` new runtime deps; `--legacy` parity verified (`Δ+0`) |
| 2026-12-25 | M3 | Miss vs. false-injection trade-off | Loose single-term activation vs. calibrated evidence tiers | **Shipped calibrated evidence tiers** (exact / alias-signal / proximity / multi-term / domain+independent high-IDF) | `mustAbstain`: `6/10 → 0/10`, `seedHeldout` FP: `3/3 → 0/3`, noise: `75.7% → 17.6%`. Trade-off: `seedHeldout` recall `13/13 → 11/13`, `fixtures` `17/17 → 13/17` (4 single-word toy prompts without `signals`) |
| 2026-12-25 | M1/M5 | Freshness vs. NTFS `statSync` latency | Blind stale cache (v0.4.0) vs. per-hook `size\|mtime\|ctime\|ino` check + bounded `loadedGraphCache` | **Kept strict freshness** (zero stale reads); flagged `5k` warm `p95` (`185ms → 929ms`) | Compile `-38%` (`17.6s → 11.0s`), RSS `-14%` (`503 → 434 MB`), `500`-node warm `p95` `111ms`, `0` deadline failures. Revisit opt-in TTL only if real corpora exceed `500+` files |
| 2026-12-25 | M4 | Optional semantic defaults | Always on vs. disabled by default with true negative rejection | **Disabled by default**; negative probability `< rejectThreshold` (0.35) now rejects auto candidates | Replaced graph-order `slice(0, limit)` with `selectSemanticShortlist` |
| Pending | Corpus | Production `plugin/sources/` inclusion | Keep empty until owner review | `corpus-100/` stays in `tests/fixtures/eval/` only | `plugin/sources/` & `plugin-antigravity/sources/` untouched |
