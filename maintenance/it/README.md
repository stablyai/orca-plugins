# Italian language pack maintenance

Source: stable Orca v1.4.323, commit d0ea8932dcc60124d16507afa9c7b3b31a541d27. Translate fresh from English; do not reuse retired Italian proposals.

Use `ORCA_DIR` for an isolated trusted validator checkout with installed dependencies and `ORCA_STABLE_DIR` for a clean detached checkout of that source. Export once in batches of 100:

```sh
node scripts/sync-language-pack.mjs export it v1.4.320 /tmp/it-batches
node scripts/translate-language-pack.mjs it /tmp/it-batches --from 1 --to 200 --jobs 3 --only 1,100,200
node scripts/translate-language-pack.mjs it /tmp/it-batches --from 1 --to 292 --jobs 4
node scripts/sync-language-pack.mjs merge it /tmp/it-batches/out-*.json
```

The commands above describe the first full build (292 batches); future exports must use their printed batch count. Pass the pilot before the full run. Translation uses gpt-6.1-terra medium, blind review in a different session and fresh confirmation of rewrites. The runner saves resumable outputs, ratings, skips, metrics and problems. Separately read risky rows against callers using gpt-6.3-astra medium. Glossary decisions live in glossary.json. Omit the protected keys listed in omitted-protected.json, including whole plural families, after every merge until the locked-text decision; host protection varies by version. Do not alter protection. Commit plugin files before generating the catalog release; publication needs separate approval.

## Plural forms: path A (first-build evidence at v1.4.320)

At the first-build source v1.4.320, English had 660 one/other families; Italian CLDR also has many. No many keys are generated: the maintenance check requires the locale categories present in the English family. The host derives additional categories from the reviewed Italian other form at load time. Evidence (repository-relative paths, first-build commit c8fecc7869c364120d9b0c0b45bdf128e4a5a538):

- `src/shared/plugins/artifacts/plugin-language-pack-artifact.ts:57-71` gives each pack an i18next resource language with its real base locale.
- `src/main/plugins/contributions/plugin-language-pack-registry.ts:108-134` loads the data catalog and registers its resource language.
- `src/shared/plugins/plugin-language-pack-i18n-resources.ts:34-39` passes the locale CLDR categories through `withPluralCategoriesFromOther` before adding resources.
- `src/shared/i18n/i18n-plural-family.ts:27-42` fills absent categories using translated other while preserving explicit forms.
- `src/renderer/src/i18n/i18n.ts:43-44` loads built-ins as-is; fr, es and pt each commit all 660 many forms.
- Pinned `pnpm-lock.yaml:5805` selects i18next 26.7.2. Its `dist/cjs/i18next.js:863-899` resolves the locale suffix before falling back through languages; the host-filled many exists before lookup.

A direct runtime check with the pinned host loader and i18next 26.7.2 returned `un elemento`, `2 elementi`, and `1000000 elementi` from a pack containing only count_one/count_other. The focused script test requires one/other, accepts omitted many only when absent from English, and rejects a missing source-defined many. Vietnamese data is not edited.

## Current coverage and review scope

Version 0.1.1 targets v1.4.323: 26,540 of 29,493 source keys are present (1,960,453 bytes / 1.870 MiB). The 2,953 omitted keys fall back to English: 2,948 protected keys and five unconfirmed or source-ambiguous keys. Exact code, commands, filenames, protocol/product names, Approve for me, Full access and the Orca Bots brand stay unchanged. Generic bot is invariant; AI model, terminal, tab, check, agent and workspace follow the updated Italian glossary.

All protected keys are [listed in omitted-protected.json](omitted-protected.json), including whole plural families, and **left out until the locked-text decision; translated and risk-read before they are added**. Compute this list against the entire target English keyspace, not only the incremental export: six newly protected existing entries had unchanged English and were not exported in this update. The engine floor remains >=1.4.246.

The native-review update used fresh translation, blind per-row ratings, independent confirmations and separate caller-based risky-language reading. Reviews addressed 107 repeated-English groups touched by this update, with 545 comparison rows, and a focused 56-row audit of the native-review decisions. Model/provider and per-session receipts are retained in the build report. Correct composed folder-name fragments stay lowercase; their consuming frames supply the article. Workspace collection filters use plural Uniti while individual workspace status uses Unito and PR status uses Unita.

Five keys remain omitted: the shared Open state/action key; an unconfirmed remote-server pairing description; two pairing errors naming a missing SSH settings section; and a mobile-pairing instruction naming a missing option. They are retried by later exports. No shared script, application code or Vietnamese data changes are part of this update.

Publication remains the owner's decision. Commit plugin files first, generate release metadata with `ORCA_DIR=... node scripts/release-entry.mjs --write`, then commit the catalog. Publication checks and script tests run in GitHub Linux CI; local operations are export, translation-data checks and release generation. Open the requested ready-for-review PR, keep the generated pin reachable, and leave merging to the owner using a merge commit.

## Native-review follow-up: Bot labels

Native-review credits: DZCyberZec and Ebbop. Existing review history above is preserved. Italian only, native review 2026-12-25: ordinary feature/section labels use invariable **Bot**; the brand **Orca Bots** stays unchanged. Version 0.1.2 changes 21 ordinary labels/references, including matching breadcrumbs and natural running-text articles, without changing the source pin or engine floor.

## Routine update: v1.4.324

Version 0.1.4 targets stable v1.4.324 (d785a30f152398afcc3be6f59f7c3c41b3a38d4c). New/changed text and previous unprotected skips were translated with separate Claude Opus 5.6 medium translation, blind review, confirmation and caller-based safety/consistency sessions. Coverage: 26,677 of 29,637 keys; 2,955 protected/policy holdouts and five unprotected skips remain English. Previous protection holdouts remain omitted even if source policy relaxed. No glossary or engine-floor change.
