# Polish language pack maintenance

Source: stable Orca v1.4.323, commit d0ea8932dcc60124d16507afa9c7b3b31a541d27. Translate fresh from English; do not reuse earlier community translations.

## Current coverage

The first pack contains 26,501 of 29,493 source keys (1,980,914 bytes / 1.889 MiB). This includes 25,247 values different from English and 1,254 reviewed unchanged values, such as retained technical terms, product names and words shared by both languages. The 2,948 protected source keys are [listed in omitted-protected.json](omitted-protected.json) and physically omitted. Another 44 skipped keys, including affected plural-family members, fall back to English; their reasons are listed in source.json.

Independent blind review rated every active row, with fresh confirmation of proposed rewrites. Caller-based consistency reading covered 2,572 rows, and a separate risky/count-sensitive reading covered 7,395 rows. Confirmed corrections were applied; unresolved rows and their whole plural families were omitted. No earlier community translations were reused.

Use the repository's existing `sync-language-pack.mjs` and `translate-language-pack.mjs` workflow, exporting batches of 100 from the pinned stable tag. Set `ORCA_DIR` to a trusted validator checkout with dependencies and `ORCA_STABLE_DIR` to a clean detached source checkout. Translation, independent blind review and fresh confirmation use separate Claude claude-opus-5-6 sessions at medium effort through a temporary, uncommitted CLI adapter. Pass pilot batches 1, 100 and 200 before the full four-job resumable run. Review every source ID and inspect ambiguous callers. Read risky rows independently against source code before inclusion.

## Plural wording

Plural strings use count-neutral wording because the maintenance tooling exports only English one/other; true few/many forms are a possible later tooling change.

The host fills missing categories from the plugin's own other translation before registering its resource bundle: pinned source `src/shared/plugins/plugin-language-pack-i18n-resources.ts:34–39` and `src/shared/i18n/i18n-plural-family.ts:33–38`. It does not fill them with English. Polish other wording must therefore work at 0, 2, 5, 11, 12–14, 21, 22 and 25. Use labels such as `Liczba plików: {{count}}`, or restructure the entire sentence. A bare genitive noun following the count is insufficient. Polish one is used only for 1; if its English source lacks the count placeholder, use neutral wording there too. Preserve placeholders exactly. Blind reviewers check every family at 1, 2, 5, 11, 21, 22 and 25 and identify any family that cannot be neutralized.

## Safety and release

Omit protected source keys and their entire plural families from the shipped locale until the locked-text decision and independent translation/risky reading. Skipped keys fall back to English and must have an explicit reason. Never change host protection. Keep glossary decisions in glossary.json, source and coverage in source.json. Read callers before settling repeated English strings or delete/remove/discard terminology.

Commit the plugin first, then generate its catalog release entry using `release-entry.mjs --write` and commit the catalog. The release pin must equal the plugin commit. Standalone validators and test suites run in GitHub CI, never on Mac or M4; generator-integrated authoring validation is allowed. Keep the PR a draft. Publishing requires separate approval and a merge commit preserving the catalog pin.
