# Indonesian language pack maintenance

Source: stable Orca v1.4.324, commit d785a30f152398afcc3be6f59f7c3c41b3a38d4c. Translate fresh from English; do not reuse earlier community translations.

Use the existing sync-language-pack.mjs and translate-language-pack.mjs workflow with batches of 100. Set ORCA_DIR to a trusted validator checkout with dependencies and ORCA_STABLE_DIR to a clean detached source checkout. Native Codex gpt-6.3-astra at medium effort performs translation, independent blind per-row review and fresh confirmation in separate sessions; a session never reviews its own output. A temporary, uncommitted command adapter selects the requested model and full-access sandbox without changing the repository runner. Pass pilot batches 1, 100 and 200 before the resumable four-job full run. Keep call receipts, ratings, corrections, confirmations and explicit skips.

## Register and terminology

Use standard software Indonesian and address the reader as Anda. Commands use base-form imperatives without -lah: Simpan, Buka, Hapus, Batal. Labels use sentence case. Settings = Pengaturan; sign in = Masuk; sign out = Keluar; discard = Buang; workspace = ruang kerja. Delete stored data = Hapus; removing an item from Orca = Keluarkan only after checking its caller. Do not make short labels identical without checking their separate callers. Translate ordinary UI nouns according to glossary.json. Search keywords are single lowercase words. Preserve Western digits and all source placeholders.

## Plurals and loading

Indonesian CLDR uses only other, including for 0 and 1. At the pinned source, src/shared/plugins/artifacts/plugin-language-pack-artifact.ts gives the resource ID its real id base locale. src/shared/plugins/plugin-language-pack-i18n-resources.ts takes that locale’s CLDR categories and passes them through withPluralCategoriesFromOther in src/shared/i18n/i18n-plural-family.ts before registration. Count-aware lookups therefore use other for all Indonesian counts. The maintenance tooling exports English one/other pairs, so one is also translated with count-neutral wording for any direct literal-key caller. Do not generate few or many keys. Preserve the source’s exact placeholders and check wording at 0, 1, 2 and larger counts.

The manifest uses execution data and has no runtime entrypoint. The host reads bounded JSON and dynamically loads parser/coverage modules during language-pack reconciliation. The existing catalogLanguagePacks and languageDropdownGroups paths supply the new language option; no layout change is needed.

## Safety and release

Omit all protected source keys and their entire plural families from the shipped locale until the locked-text decision and an independent risky reading. The exact list is in omitted-protected.json. Other skipped keys must have explicit reasons in source.json. Resolve same-English/different-translation groups by caller; independently read destructive actions, permissions, approvals, sign in/out, secrets, payments, protected-adjacent and count-sensitive rows. Translate the English faithfully and retain each label’s UI role and brevity. Caller reading resolves linguistic ambiguity; incomplete English behavior descriptions become upstream source-copy notes, not expanded Indonesian implementation documentation. Preserve the original ratings and coordinator settlements. Never change host protection.

Commit the plugin first, then generate its catalog release with release-entry.mjs --write and commit the catalog. The catalog pin must equal the plugin commit. Standalone validators and test suites run in GitHub CI, never on Mac or M4; authoring-generator integrated checks are part of producing the data. Open a ready PR and wait for exact-head CI green. The owner reviews and merges; do not merge or release.
