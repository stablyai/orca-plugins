# Language pack maintenance

Maintenance lives in `maintenance/vi/`. `source.json` pins the stable source tag and commit; both old and new English catalogs are read from git, never copied here. The pin records the English source for the populated catalog. Full translation, cleanup and the separate independent reading of saved rewrites are complete. Trial translation speed was about 40 seconds per 100 texts; allow roughly 3–4 hours for translation passes over 290 batches including overhead, with review and fixes additional.

From the repository root, set `ORCA_DIR` to a trusted Orca checkout with dependencies installed and all required source commits fetched:

```sh
node scripts/sync-language-pack.mjs export vi v1.4.315 /tmp/vi-batches
node scripts/sync-language-pack.mjs check vi /tmp/vi-batches/in-001.json
node scripts/sync-language-pack.mjs merge vi /tmp/vi-batches/out-*.json
```

Export is read-only except its output directory, which must not contain old input batches. It exports added/missing keys and changed English values, expands changed plural families, and marks locked keys. Each row has a stable export id, key and English; changed English also carries the old translation. Translate only the `translation` field, keeping metadata intact. Each file contains at most 100 rows.

A different session reviews every row, including destructive actions, permissions, ambiguous terms and contextual glossary rules. After all fixes are verified, that reviewer sets the file-level `reviewed` flag to `true`. This flag records the review assertion; the script cannot verify reviewer identity. `check` verifies a single complete batch. `merge` requires every exported batch for that source, checks source pins, ids, placeholders, tags, whole plural families, glossary and host limits, then removes retired keys and advances the source pin. It never translates text. Run again after an interrupted merge; a crash between the catalog and pin writes can cause harmless re-review of changed text.

Use the latest stable desktop release tag, never main or a prerelease. Export does not query GitHub; the operator/automation must verify the latest stable tag before calling it. Current target: v1.4.315, commit 6aa3a2aeef65267dc1e9a6dd6f259c98294621da. Validators are loaded from ORCA_DIR; use a reviewed current checkout because checks evolve across host versions. Keep the glossary as the single term source; only clear forbidden words are machine-gated, while product names, contextual English terms, gỡ versus xóa and tone require review.

Before release, run Orca’s plugin validator and independent review. A maintainer must approve releasing separately. The populated pack has a catalog listing and generated release entry; refresh its release metadata with the repository release tools after plugin changes. Skipped texts show in English and are tried again at the next update.

## Batch runner

Create a clean detached checkout of the pinned stable tag (for example `/tmp/orca-vi-stable-v1.4.315`) and set `ORCA_STABLE_DIR` to it. Keep `ORCA_DIR` pointed at a trusted validator checkout with installed dependencies. The runner starts fresh `codex exec` sessions with gpt-6.1-terra, medium effort, approval never, read-only access and no subagents. It reads structured JSON from the last-message file; source keys and English are joined locally and never rewritten by a model.

```sh
node scripts/translate-language-pack.mjs vi /tmp/vi-batches --from 1 --to 290 --jobs 4
# Sparse pilot selection; does not run batches between those listed:
node scripts/translate-language-pack.mjs vi /tmp/vi-batches --from 1 --to 200 --jobs 3 --only 1,100,200
```

A fresh session confirms reviewer rewrites and post-review repairs; only ok-rated rewrites are retained. Intentional unchanged English of two or more words needs explicit reviewer confirmation. Legacy files require a nonempty confirmedBy identifying a separate completed check; never set it before that check finishes.

The runner checks translations, repairs only failing rows once, then has a separate session review the batch blind to its author, rating every id ok/minor/major and correcting every non-OK row. Missing or duplicate ratings reject the review. It saves `out-NNN.json`, `review-NNN.json` and per-stage timing/token metrics as `NNN-metrics.json`. `problems.json` records unresolved rows/errors; a rerun validates and skips completed outputs. Run only one runner per batch directory at a time. Failed checks and unconfirmed English are listed as skipped ids with reasons; other rows remain usable. A rerun keeps reporting those skips and exits 1. The runner stops scheduling batches on a usage limit or two session errors, preserving completed outputs. It does not merge catalogs or release plugins. A key-specific forbidden-word exception for a product name uses `exceptions: { "exact.catalog.key": ["browser"] }` in the glossary; other keys still fail that word.

The current exporter supplies English plural categories. Languages requiring additional CLDR forms are not supported by this maintenance workflow yet. Reviewed/skipped flags are assertions, not cryptographic reviewer authentication. Skipped ids and reasons omit those translations at merge and clear prior values, restoring English fallback.

Recheck Workspace Cleanup delete-versus-archive behavior in source at every targeted release; the current glossary observation is specific to v1.4.315.
