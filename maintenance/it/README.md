# Italian language pack maintenance

Source: stable Orca v1.4.320, commit c8fecc7869c364120d9b0c0b45bdf128e4a5a538. Translate fresh from English; do not reuse retired Italian proposals.

Use `ORCA_DIR` for an isolated trusted validator checkout with installed dependencies and `ORCA_STABLE_DIR` for a clean detached checkout of that source. Export once in batches of 100:

```sh
node scripts/sync-language-pack.mjs export it v1.4.320 /tmp/it-batches
node scripts/translate-language-pack.mjs it /tmp/it-batches --from 1 --to 200 --jobs 3 --only 1,100,200
node scripts/translate-language-pack.mjs it /tmp/it-batches --from 1 --to 292 --jobs 4
node scripts/sync-language-pack.mjs merge it /tmp/it-batches/out-*.json
```

The commands above describe the first full build (292 batches); future exports must use their printed batch count. Pass the pilot before the full run. Translation uses gpt-6.1-terra medium, blind review in a different session and fresh confirmation of rewrites. The runner saves resumable outputs, ratings, skips, metrics and problems. Separately read risky rows against callers using gpt-6.3-astra medium. Glossary decisions live in glossary.json. Omit the protected keys listed in omitted-protected.json, including whole plural families, after every merge until the locked-text decision; host protection varies by version. Do not alter protection. Commit plugin files before generating the catalog release; publication needs separate approval.

## Plural forms: path A

At the pinned source, English has 660 one/other families; Italian CLDR also has many. No many keys are generated: the maintenance check requires the locale categories present in the English family. The host derives additional categories from the reviewed Italian other form at load time. Evidence (repository-relative paths, pinned commit above):

- `src/shared/plugins/artifacts/plugin-language-pack-artifact.ts:57-71` gives each pack an i18next resource language with its real base locale.
- `src/main/plugins/contributions/plugin-language-pack-registry.ts:108-134` loads the data catalog and registers its resource language.
- `src/shared/plugins/plugin-language-pack-i18n-resources.ts:34-39` passes the locale CLDR categories through `withPluralCategoriesFromOther` before adding resources.
- `src/shared/i18n/i18n-plural-family.ts:27-42` fills absent categories using translated other while preserving explicit forms.
- `src/renderer/src/i18n/i18n.ts:43-44` loads built-ins as-is; fr, es and pt each commit all 660 many forms.
- Pinned `pnpm-lock.yaml:5805` selects i18next 26.7.2. Its `dist/cjs/i18next.js:863-899` resolves the locale suffix before falling back through languages; the host-filled many exists before lookup.

A direct runtime check with the pinned host loader and i18next 26.7.2 returned `un elemento`, `2 elementi`, and `1000000 elementi` from a pack containing only count_one/count_other. The focused script test requires one/other, accepts omitted many only when absent from English, and rejects a missing source-defined many. Vietnamese data is not edited.

## Current coverage and review scope

The first pack targets v1.4.320: 26,196 of 29,166 source keys are present (1,913,002 bytes / 1.824 MiB). The 2,970 omitted keys fall back to English: 2,919 protected source keys plus 51 other skipped/family keys. Technical terms, product names, Approve for me and Full access remain English.

All 2,919 protected source keys are [listed in omitted-protected.json](omitted-protected.json) and **left out until the locked-text decision; translated and risk-read before they are added**. Their whole plural families are omitted. This avoids shipping unread copy to older supported hosts whose protection lists differ. The engine floor remains >=1.4.246. Do not restore these entries during an update before the separate decision and required translation/risky reading.

The separate risky-language reading covers all 1,673 unprotected risky source rows, with fresh confirmation of accepted fixes. Protected rows are not included in that reading and none are shipped. The other 51 skipped keys are retried by future exports.

Publication requires separate approval. Commit plugin files first, generate release metadata with `ORCA_DIR=... node scripts/release-entry.mjs --write`, then commit the catalog and run all checks. Keep the PR a draft until approved separately; merge with a merge commit when publishing so the generated release pin remains reachable.
