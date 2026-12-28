# Polish language pack maintenance

Source: stable Orca v1.4.326, commit 27524a42ce82a97ec55cf1ea27f0c7c4179a1dd2. Translate fresh from English; do not reuse earlier community translations.

The v1.4.326 English catalog is byte-identical to v1.4.325: no new, changed or retired rows. All settled translations and unresolved fallbacks are retained unchanged; this update advances only source provenance.

## Current coverage

The current pack contains 27,000 of 30,004 source keys (2,036,683 bytes / 1.942 MiB): 25,738 values differ from English and 1,262 reviewed values are unchanged. All 2,992 protected source keys are physically omitted and listed in omitted-protected.json. Twelve other skipped keys, including unresolved plural-family members, fall back to English, with reasons in source.json.

The v1.4.325 update carries existing translations forward. It accepts translations for 402 new source rows, 16 changed source rows and five retried or related-family rows; 82 retired catalog keys were removed. Earlier unprotected skips were retried once; unresolved rows remain English.

Use the maintained translation-data functions unchanged, exporting batches of 100 from a clean detached stable checkout. Translation, blind review, fresh confirmation and separate risky reading use fresh native Codex gpt-6.3-astra medium sessions; no session reviews its own output. The approved temporary orchestrator filters protected rows before model calls, preserves original ids and exact maintained runner prompts, and records protected omissions separately for the checker. It imports runBatch, checkRows, checkPlurals and mergeCatalog without modifying them. Read every ambiguous caller. Calls are sequential and use the coordinator-approved shared advisory lock; stop on a throttle or quota error without a retry or provider switch. Temporary authoring helpers are never committed.

## Plural wording

Plural strings use count-neutral wording because the maintenance tooling exports only English one/other; true few/many forms are a possible later tooling change.

The host fills missing categories from the plugin's own other translation before registering its resource bundle: pinned source `src/shared/plugins/plugin-language-pack-i18n-resources.ts:34–39` and `src/shared/i18n/i18n-plural-family.ts:33–38`. It does not fill them with English. Polish other wording must therefore work at 0, 2, 5, 11, 12–14, 21, 22 and 25. Use labels such as `Liczba plików: {{count}}`, or restructure the entire sentence. A bare genitive noun following the count is insufficient. Polish one is used only for 1; if its English source lacks the count placeholder, use neutral wording there too. Preserve placeholders exactly. Blind reviewers check every family at 1, 2, 5, 11, 21, 22 and 25 and identify any family that cannot be neutralized.

## Safety and release

Omit protected source keys and their entire plural families from the shipped locale until the locked-text decision and independent translation/risky reading. Skipped keys fall back to English and must have an explicit reason. Never change host protection. Keep glossary decisions in glossary.json, source and coverage in source.json. Read callers before settling repeated English strings or delete/remove/discard terminology.

Commit and push only the language plugin and its maintenance files. Stop there: Eng - Dev Ops generates catalog releases on Omarchy and the coordinator commits them. Never run release-entry, check-catalog, standalone validators or test suites on Mac or M4. Integrated translation-data authoring checks are allowed. Do not open a PR or merge unless separately instructed; publication requires coordinator approval.
