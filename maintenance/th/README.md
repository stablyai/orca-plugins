# Thai language pack maintenance

Source: stable Orca v1.4.324, commit d785a30f152398afcc3be6f59f7c3c41b3a38d4c. Translate fresh from English; do not reuse earlier community translations.

## Authoring

Use the repository's existing `sync-language-pack.mjs` and `translate-language-pack.mjs` workflow, exporting batches of 100 from the pinned stable tag. Set `ORCA_DIR` to a trusted validator checkout with dependencies and `ORCA_STABLE_DIR` to a clean detached source checkout. Translation, blind review, fresh confirmation and the separate caller-based risky reading use separate native Codex gpt-6.3-astra sessions at medium effort through a temporary, uncommitted command adapter. Never resume a translation session for its review. Pass pilot batches 1, 100 and 200 before the full four-job resumable run. Read ambiguous callers and independently review every source ID. Do not silently switch providers after a quota or transport failure.

Use neutral, polite UI Thai without politeness particles. Buttons use short verbs, and prose uses คุณ only where a subject is needed. Preserve Western digits, placeholders, tags, code and product names. Translate everyday UI nouns according to glossary.json. Delete stored data is ลบ, removal from Orca is นำออก, discard is ละทิ้ง, and cancel is ยกเลิก; inspect the caller before choosing a destructive-action verb. Search keywords are single natural lowercase words (Thai itself has no letter case).

## Plurals

Thai has only the CLDR other category. The pinned host derives the resource-language base from the pack's locale (`src/shared/plugins/artifacts/plugin-language-pack-artifact.ts`) and registers native plural categories (`src/shared/plugins/plugin-language-pack-i18n-resources.ts`). `withPluralCategoriesFromOther` in `src/shared/i18n/i18n-plural-family.ts` fills missing categories from the plugin's own other value. Counted Thai text uses other for 0 and 1 as well as all other counts. Every other string must read correctly for every count.

The maintenance tooling exports the English one/other families. Keep exported one forms grammatically count-neutral, preserving their exact source placeholders and any literal source number, including 1. Do not erase count information or invent a number when the source has none. Do not invent few or many entries. Inspect callers that use literal plural-suffixed keys without a count, and review both forms at 0, 1 and larger counts.

## Safety and release

Protected source keys and their complete plural families are physically absent from the shipped locale and listed in omitted-protected.json. Leave them out until the locked-text decision and an independent risky reading. Skipped unprotected keys fall back to English and need a reason in source.json. Never change host protection.

Commit plugin files first. On the approved Linux or hosted producer, add the new catalog listing, then generate release metadata with `ORCA_DIR=... node scripts/release-entry.mjs --write` and commit the catalog. The pin must equal the plugin commit. Standalone validators and test suites run in GitHub Linux CI, never on Mac or M4; authoring uses the existing runner's integrated data checks. Open a ready PR and require green CI on its exact head. The owner reviews and merges; do not publish or merge as part of authoring.

No artwork, runtime code, built-in locale or layout change is part of this data-only pack. Users see a new ไทย language option in the existing language picker.

## Coverage

The v1.4.324 export contains 29,637 source entries. This pack contains 26,683 entries and omits all 2,954 protected entries and complete protected plural families. There are no unprotected omissions.

25,831 values differ from the English source; 852 are intentionally unchanged product names, code, retained terms or numeric templates. These are source-entry counts, not a measurement of visible UI coverage. The UTF-8 locale file is 3,307,781 bytes (3.155 MiB), within the host's 5 MiB limit. Exact counts are recorded in source.json.
