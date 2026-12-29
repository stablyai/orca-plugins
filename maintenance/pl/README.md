# Polish language pack maintenance

Source: stable Orca v1.4.327, commit 34283ef696c52425cdcc9b72a966585890ca8aef.

## Current coverage

The pack contains 27,147 of 30,244 source keys (2,047,480 bytes / 1.953 MiB), with 3,091 protected host-policy keys physically omitted and six unprotected English fallbacks listed with reasons in source.json. This update accepts 171 new, ten changed and nine retried or related-family rows; 28 retired catalog keys were removed.

Translation, blind review, fresh confirmation and separate risky reading use distinct agy gemini-4-neon-high sessions, sequentially under the coordinator-approved shared lock. Protected keys and whole plural families come from the pinned host policy. Original ids and maintained prompts/checks are preserved in the temporary, uncommitted compact orchestrator. Integrated checks run per batch and rebuilt original source window before the unchanged merge. Unconfirmed rows remain English; no model output is edited to pass checks.

## Plural wording

Plural strings use count-neutral wording because the maintenance tooling exports only English one/other; true few/many forms are a possible later tooling change.

The host fills missing categories from the plugin's own other translation before registering its resource bundle: pinned source `src/shared/plugins/plugin-language-pack-i18n-resources.ts:34–39` and `src/shared/i18n/i18n-plural-family.ts:33–38`. It does not fill them with English. Polish other wording must therefore work at 0, 2, 5, 11, 12–14, 21, 22 and 25. Use labels such as `Liczba plików: {{count}}`, or restructure the entire sentence. A bare genitive noun following the count is insufficient. Polish one is used only for 1; if its English source lacks the count placeholder, use neutral wording there too. Preserve placeholders exactly. Blind reviewers check every family at 1, 2, 5, 11, 21, 22 and 25 and identify any family that cannot be neutralized.

## Safety and release

Omit protected source keys and their entire plural families from the shipped locale until the locked-text decision and independent translation/risky reading. Skipped keys fall back to English and must have an explicit reason. Never change host protection. Keep glossary decisions in glossary.json, source and coverage in source.json. Read callers before settling repeated English strings or delete/remove/discard terminology.

Commit and push only the language plugin and its maintenance files. Stop there: Eng - Dev Ops generates catalog releases on Omarchy and the coordinator commits them. Never run release-entry, check-catalog, standalone validators or test suites on Mac or M4. Integrated translation-data authoring checks are allowed. Do not open a PR or merge unless separately instructed; publication requires coordinator approval.
