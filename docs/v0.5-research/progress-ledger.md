# Buzzwords v0.5 Progress Ledger

Compact per-task scorecard (no raw prompts, secrets, or private paths).

| Milestone / Task | Status | Tests | Drift Guard | Key Metrics / Notes |
| :--- | :---: | :---: | :---: | :--- |
| Research cleanup (`LIVE_TEST_REVIEW.txt`) | DONE | `validate_output.py` PASS | — | `33/33` repos, `1,311/1,311` locators, `200/200` draft refs, `21/21` URLs verified |
| M0 Baseline & feedback loop | DONE | `21/21` files (`102/102`) | LOCKED | Frozen SHA-256 lock (`v0.5-m0-lock.json`) + perf baseline (`v0.5-m0-perf.json`) |
| M1 Scope identity & freshness | DONE | `22/22` files (`106/106`) | PASS | Same-size forced-mtime edit caught, corrupt `graph.json` self-heals, nearest marker walk bounded, no-`dataDir` isolation |
| M2 Tokenizer, stages & A/B/C bake-off | DONE | `v5-m2-tokenizer` `4/4` | — | `C` BM25F won on `seedTuning` (`11/11`, `0.9809` nDCG, `20%` raw noise vs `72%` control, `0` new deps) |
| M3 Activation, graph, delivery, traces | DONE | `v5-m3-activation` `4/4` | `0/10` FP | `mustAbstain`: `6/10 → 0/10`; `seedHeldout` FP: `3/3 → 0/3`, noise: `75.7% → 17.6%` (recall trade-off: `11/13` vs `13/13`); `fixtures`: `13/17`, `0%` noise |
| M4 Semantic rejection & shortlist | DONE | `v5-m4-semantic-reject` `2/2` | — | Provider `noul < 0.35` rejects auto candidate cleanly; `selectSemanticShortlist` replaces graph-order truncation |
| Corpus workstream (`corpus-100`) | DONE | `compileGraph` `0` errors | `0/10` FP | `24` seed + `76` verified drafts across `16` domains (`tests/fixtures/eval/corpus-100/` only; `plugin/sources/` clean) |
| M5 Perf, bundle, manifests, hosts, install | DONE | `25/25` (`116/116`), `release:check` `12/12`, `check:hosts` PASS, `check:install` PASS | `--legacy` `Δ+0` | Compile `-38%` (`5k`), RSS `-14%` (`5k`), `coldSubprocess` `169–208ms`. Trade-off: M1 NTFS freshness raises `500`-node warm `p95` `18→111ms`, `5k` `185→929ms` (`0` deadline failures) |
| Decoupled HF packs + `freshnessTtlMs` (`v0.5.0`) | DONE | `27/27` (`123/123`), `release:check` `12/12`, dry-run install PASS | `0/10` FP | Single `bundle.json` per pack version, SHA-256 + SSRF + traversal + cycle guards, `core` + `16` domain packs exported to `scratch/hf-export/`, `shareAlike: true` on `security`/`reporting` |
