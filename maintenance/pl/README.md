# Polish language pack maintenance

Source: stable Orca v1.4.324, commit d785a30f152398afcc3be6f59f7c3c41b3a38d4c. Translate fresh from English; do not reuse earlier community translations.

## Current coverage

The current pack contains 26,677 of 29,637 source keys (2,004,168 bytes / 1.911 MiB): 25,416 values differ from English and 1,261 reviewed values are unchanged. All 2,954 protected source keys are physically omitted and listed in omitted-protected.json. Six other skipped keys fall back to English, with reasons in source.json.

The v1.4.324 update carries existing translations forward. It translates 201 new/changed rows and 38 retried or related-family rows; 47 retired catalog keys were removed. Separate blind review and fresh confirmation cover the update; an independent caller-based risky/count-sensitive reading rated all 239 accepted update rows, with two confirmed corrections applied. Earlier unprotected skips were retried once; unresolved rows remain English.

Use the repository's existing `sync-language-pack.mjs` and `translate-language-pack.mjs` workflow, exporting batches of 100 from the pinned stable tag. Set `ORCA_DIR` to a trusted validator checkout with dependencies and `ORCA_STABLE_DIR` to a clean detached source checkout. Translation, independent blind review and fresh confirmation use separate Claude claude-opus-5-6 sessions at medium effort through a temporary, uncommitted CLI adapter. Pass pilot batches 1, 100 and 200 before the full four-job resumable run. Review every source ID and inspect ambiguous callers. Read risky rows independently against source code before inclusion.

## Plural wording

Plural strings use count-neutral wording because the maintenance tooling exports only English one/other; true few/many forms are a possible later tooling change.

The host fills missing categories from the plugin's own other translation before registering its resource bundle: pinned source `src/shared/plugins/plugin-language-pack-i18n-resources.ts:34–39` and `src/shared/i18n/i18n-plural-family.ts:33–38`. It does not fill them with English. Polish other wording must therefore work at 0, 2, 5, 11, 12–14, 21, 22 and 25. Use labels such as `Liczba plików: {{count}}`, or restructure the entire sentence. A bare genitive noun following the count is insufficient. Polish one is used only for 1; if its English source lacks the count placeholder, use neutral wording there too. Preserve placeholders exactly. Blind reviewers check every family at 1, 2, 5, 11, 21, 22 and 25 and identify any family that cannot be neutralized.

## Safety and release

Omit protected source keys and their entire plural families from the shipped locale until the locked-text decision and independent translation/risky reading. Skipped keys fall back to English and must have an explicit reason. Never change host protection. Keep glossary decisions in glossary.json, source and coverage in source.json. Read callers before settling repeated English strings or delete/remove/discard terminology.

Commit the plugin first, then generate its catalog release entry using `release-entry.mjs --write` and commit the catalog. The release pin must equal the plugin commit. Standalone validators and test suites run in GitHub CI, never on Mac or M4; generator-integrated authoring validation is allowed. Keep the PR a draft. Publishing requires separate approval and a merge commit preserving the catalog pin.
