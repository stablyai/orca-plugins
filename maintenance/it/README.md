# Italian language pack maintenance

Source: stable Orca v1.4.328, commit 4f816346f01766765b7f5898dac160e3fed0160a. Translate fresh from English; do not reuse retired Italian proposals.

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

## Native-review coverage and review scope (0.1.1)

Version 0.1.1 targets v1.4.323: 26,540 of 29,493 source keys are present (1,960,453 bytes / 1.870 MiB). The 2,953 omitted keys fall back to English: 2,948 protected keys and five unconfirmed or source-ambiguous keys. Exact code, commands, filenames, protocol/product names, Approve for me, Full access and the Orca Bots brand stay unchanged. Generic bot is invariant; AI model, terminal, tab, check, agent and workspace follow the updated Italian glossary.

All protected keys are [listed in omitted-protected.json](omitted-protected.json), including whole plural families, and **left out until the locked-text decision; translated and risk-read before they are added**. Compute this list against the entire target English keyspace, not only the incremental export: six newly protected existing entries had unchanged English and were not exported in this update. The engine floor remains >=1.4.246.

The native-review update used fresh translation, blind per-row ratings, independent confirmations and separate caller-based risky-language reading. Reviews addressed 107 repeated-English groups touched by this update, with 545 comparison rows, and a focused 56-row audit of the native-review decisions. Model/provider and per-session receipts are retained in the build report. Correct composed folder-name fragments stay lowercase; their consuming frames supply the article. Workspace collection filters use plural Uniti while individual workspace status uses Unito and PR status uses Unita.

Five keys remain omitted: the shared Open state/action key; an unconfirmed remote-server pairing description; two pairing errors naming a missing SSH settings section; and a mobile-pairing instruction naming a missing option. They are retried by later exports. No shared script, application code or Vietnamese data changes are part of this update.

Publication remains the owner's decision. Publish plugin files first, generate release metadata with `scripts/release-entry.mjs --write` in hosted CI, then commit the exact generated catalog diff. Publication checks and script tests run in GitHub Linux CI; local operations are export and the maintained runner's integrated translation-data checks and merge. Do not run local tests, standalone validators or release generation on the Mac. Open the requested ready-for-review PR, keep the generated pin reachable, and leave merging to the owner using a merge commit.

## Native-review follow-up: Bot labels

Native-review credits: DZCyberZec and Ebbop. Existing review history above is preserved. Italian only, native review 2026-12-25: ordinary feature/section labels use invariable **Bot**; the brand **Orca Bots** stays unchanged. Version 0.1.2 changes 21 ordinary labels/references, including matching breadcrumbs and natural running-text articles, without changing the source pin or engine floor.

## Routine update: v1.4.324

Version 0.1.4 targets stable v1.4.324 (d785a30f152398afcc3be6f59f7c3c41b3a38d4c). New/changed text and previous unprotected skips were translated with separate Claude Opus 5.6 medium translation, blind review, confirmation and caller-based safety/consistency sessions. Coverage: 26,677 of 29,637 keys; 2,955 protected/policy holdouts and five unprotected skips remain English. Previous protection holdouts remain omitted even if source policy relaxed. No glossary or engine-floor change.

## Routine update: v1.4.326

Version 0.1.6 targets stable v1.4.326 (27524a42ce82a97ec55cf1ea27f0c7c4179a1dd2), directly from the shipped v1.4.324 source. The v1.4.325 and v1.4.326 English catalogs have identical keys and values. Coverage: 27,007 of 30,004 source keys, 2,010,268 bytes (1.917 MiB). Accepted: 410 new texts, 16 changed texts and four retries. All 83 retired source keys are removed.

The 3,425-row export contains 2,991 protected exclusions and 434 unprotected candidates. Forty-four settled rows with byte-identical English were reused; the other 390 were grouped in four compact batches of 100, 100, 100 and 90 original ids. Separate translation, blind per-id review, fresh confirmation and caller-based risky readings were completed. Every rebuilt canonical window passed the unchanged maintained row and plural checks before the maintained integrated merge. Native session receipts, compact-to-window mapping and exact changed rows are retained in the build report.

All 2,992 current protected keys are absent, including `auto.lib.agent.catalog.muse_label` and `auto.components.sidebar.WorktreeContextMenu.250de158fd`, whose unchanged English kept them out of the incremental export. The historical holdout `auto.components.automations.AutomationsPage.cd8397cc32` also remains absent. All 2,993 holdouts, including whole plural families, are listed in omitted-protected.json and stay left out until the locked-text decision; translated and risk-read before they are added.

Four unprotected keys remain English and will be retried:

- `auto.components.TaskPage.606a85c774`: the shared Open key serves both status/filter and opening-action callers; it needs a source-key split.
- `settings.unifiedSidebar.newChatsStartInDescription`: fresh confirmation rejected the option-reference wording.
- `startPage.keptAsDraft`: fresh confirmation found an unclear pronoun referring to the unsent text.
- `threads.archiveRunning`: fresh confirmation found ambiguous placement of “first.”

The glossary, informal tu address, engine floor, artwork and contributor credits are unchanged. No shared script, runtime code or other language is modified. Tests, standalone validators and catalog generation run only in hosted Linux CI; local authoring used the maintained integrated translation-data checks and merge.

## Routine update for v1.4.327

Version 0.1.7 targets stable v1.4.327. The pack includes 27,152 of 30,244 keys (2,020,665 bytes). The full host policy excludes 3,091 keys. One historical holdout also stays omitted. No unprotected keys remain in English fallback.

The update includes 173 new texts, 10 changed texts, four previously deferred translations and one plural sibling. The old Open key now covers status and filters. Opening actions and the View noun have separate keys. Thanks to matteoeusebi for the suggestions in #132, including the explicit reference to the saved draft text.

Two batches of 100 and 88 went through translation, blind review, fresh confirmation and separate review of sensitive wording. The maintained row and plural checks ran on every rebuilt window before the integrated merge. The glossary, informal tu, engine floor, credits and cover are unchanged.

Use **Conversazioni** for the Threads view and **conversazione** for a single item, with feminine agreement in actions and statuses. This includes the sidebar, mobile announcement and snooze controls. Keep the existing terms for external messaging threads, code review discussions and provider commands. The glossary file is unchanged.

## Routine update for v1.4.328

Version 0.1.8 targets stable Orca v1.4.328. 27,218 of 30,629 English keys ship in Italian (2,029,626 bytes). The full host policy excludes 3,409 keys and one historical holdout remains omitted. The only unprotected fallback is the MCP Apps search keyword.

The update accepts 238 new texts and 10 changed texts. No retries were needed from the previous release. It removes 119 retired entries.

The export contained 3,610 rows. We excluded 3,361 protected rows and reviewed the remaining 249 in batches of 9, 100, 100 and 40. Each batch used separate translation, blind review, fresh confirmation and sensitive-text review sessions. The maintained row and plural checks ran on every batch and all 37 rebuilt windows before the integrated merge. The protected Show app and Extensions labels stay in English when referenced in instructions. The glossary, informal tu address, engine floor, credits and artwork are unchanged.

Retry `components.settings.nativeChat.mcpAppsSearchMcp` in the next export. Confirmation rejected the English plural after the batch had used its repair pass.

## Routine update for v1.4.329

Version 0.1.9 targets stable Orca v1.4.329. 27,246 of 30,673 English keys ship in Italian (2,032,223 bytes). The full host policy excludes 3,414 keys (removing 11 newly protected keys) and 12 historical holdouts remain omitted. The only unprotected fallback is `settings.automaticUpdates.serverDescription`.

The update accepts 105 new texts, 58 changed texts and 1 retry (`components.settings.nativeChat.mcpAppsSearchMcp`). It removes 67 retired shipped entries.

The export contained 3,580 rows. We excluded 3,415 protected rows and reviewed the remaining 165 in batches of 10, 100 and 55. Each batch used separate translation, blind review, fresh confirmation and sensitive-text review sessions, followed by batch 002's single repair pass and focused alignment passes for the protected `Exported file` label, pack Settings/UI labels and unified `Accesso CLI di {{agent}}` wording. The maintained row and plural checks ran on every batch and all 36 rebuilt windows before the integrated merge. The glossary, informal tu address, engine floor, credits and artwork are unchanged.

Retry `settings.automaticUpdates.serverDescription` in the next export. Fresh confirmation rejected the omitted remote-host reference after batch 003 had already used its single repair pass.

## Routine update for v1.4.330

Version 0.1.10 targets stable Orca v1.4.330. 27,544 of 31,071 English keys ship in Italian (2,059,145 bytes). The full v1.4.330 host policy excludes 3,527 keys (removing 10 newly protected keys); zero protected keys ship and zero unprotected English fallbacks remain.

The update accepts 343 new texts, 16 changed texts and 14 retries/newly unprotected keys (including `settings.automaticUpdates.serverDescription`, `bots.lark.manual.copyPairingCode`, and all 12 keys dropped from host protection). It removes 49 retired shipped entries.

The export contained 3,890 rows. We excluded 3,517 protected rows and reviewed the remaining 373 in compact batches of 10, 100, 100, 100 and 63. Each batch used separate translation, blind review, fresh confirmation and sensitive-text review sessions, followed by a focused two-row UI-label alignment pass (`Posizione del worktree` and `Impostazioni > Chat e voce > Interfaccia della chat`). The maintained row and plural checks ran on every batch and all 39 rebuilt windows before the integrated merge. The glossary, informal tu address, engine floor, credits and artwork are unchanged.
