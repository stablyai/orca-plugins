# Thai language pack maintenance

Source: stable Orca v1.4.327, commit 34283ef696c52425cdcc9b72a966585890ca8aef. Translate fresh from English; do not reuse earlier community translations.

## Authoring

Use the repository's unchanged sync-language-pack.mjs and translate-language-pack.mjs authoring workflow, exporting new or changed source rows in batches of 100 from the pinned stable tag. Carry byte-identical reviewed translations forward. Set ORCA_DIR and ORCA_STABLE_DIR to the clean detached stable checkout with existing dependencies. The owner-approved route for this refresh is agy gemini-4-neon-high without an --effort flag, sandbox enabled and slash commands disabled, through an uncommitted task-local adapter. Use a new session for translation, blind review, fresh confirmation and the separate risky caller reading; no session reviews its own output. Serialize calls with the shared Python fcntl advisory lock before the maintained call timeout starts. Independently rate every translated ID, inspect ambiguous callers and retain per-call evidence. Follow the current owner stop rules and never silently switch providers.

Use neutral, polite UI Thai without politeness particles. Buttons use short verbs, and prose uses คุณ only where a subject is needed. Preserve Western digits, placeholders, tags, code and product names. Translate everyday UI nouns according to glossary.json. Delete stored data is ลบ, removal from Orca is นำออก, discard is ละทิ้ง, and cancel is ยกเลิก; inspect the caller before choosing a destructive-action verb. Search keywords are single natural lowercase words (Thai itself has no letter case).

## Plurals

Thai has only the CLDR other category. The pinned host derives the resource-language base from the pack's locale (`src/shared/plugins/artifacts/plugin-language-pack-artifact.ts`) and registers native plural categories (`src/shared/plugins/plugin-language-pack-i18n-resources.ts`). `withPluralCategoriesFromOther` in `src/shared/i18n/i18n-plural-family.ts` fills missing categories from the plugin's own other value. Counted Thai text uses other for 0 and 1 as well as all other counts. Every other string must read correctly for every count.

The maintenance tooling exports the English one/other families. Keep exported one forms grammatically count-neutral, preserving their exact source placeholders and any literal source number, including 1. Do not erase count information or invent a number when the source has none. Do not invent few or many entries. Inspect callers that use literal plural-suffixed keys without a count, and review both forms at 0, 1 and larger counts.

## Safety and release

Protected source keys and their complete plural families are physically absent from the shipped locale and listed in omitted-protected.json. Leave them out until the locked-text decision and an independent risky reading. Skipped unprotected keys fall back to English and need a reason in source.json. Never change host protection.

Commit plugin files first. On the approved Linux or hosted producer, add the new catalog listing, then generate release metadata with `ORCA_DIR=... node scripts/release-entry.mjs --write` and commit the catalog. The pin must equal the plugin commit. Standalone validators and test suites run in GitHub Linux CI, never on Mac or M4; authoring uses the existing runner's integrated data checks. Open a ready PR and require green CI on its exact head. The owner reviews and merges; do not publish or merge as part of authoring.

No artwork, runtime code, built-in locale or layout change is part of this data-only pack. The existing ไทย language option remains in the language picker.

## Coverage

The v1.4.327 catalog contains 30,244 source entries. This pack ships 27,153 entries and omits all 3,091 protected keys and complete plural families from the pinned host policy. It has 0 unprotected English fallbacks, individually recorded with reasons in source.json.

26,296 values differ from English; 857 intentionally retain product names, code, prescribed technical terms or numeric templates. These source-entry counts are not visible UI coverage. The UTF-8 locale is 3,382,489 bytes (3.226 MiB), below the 5 MiB limit.

For this update, carry forward source-identical reviewed translations and retry unprotected fallbacks when unblocked. Build the full protected inventory directly from the pinned host policy, expanding whole plural families; do not rely on export flags alone. agy calls use the existing task-local adapter and shared advisory lock before the maintained call timeout. Publication uses guarded Git Data API UTF-8 blobs, with hosted catalog generation and exact-head CI; no local tests or standalone validators.
