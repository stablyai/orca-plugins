# Ukrainian language pack maintenance

Source: stable Orca v1.4.326, commit 27524a42ce82a97ec55cf1ea27f0c7c4179a1dd2. Translate fresh from English; do not reuse earlier community proposals or the Russian locale.

Use the existing sync-language-pack.mjs exporter and merger with locale uk. Export batches of 100 from a clean detached stable checkout; the first build has 29,493 texts in 295 batches. Run pilot batches 1, 100 and 200 before the resumable full run with four jobs. Translation, blind review rating every id, fresh confirmation and a separate caller-based risky reading use Claude claude-opus-5-6 with medium effort, each in a different session. The provider adapter is temporary authoring infrastructure and is not shipped.

Glossary decisions live in glossary.json. Omit every protected key listed in omitted-protected.json and whole affected plural families after merging; protection differs across supported hosts. Missing and skipped translations fall back to English. Protected copy requires a separate decision, translation and risky reading before it may be added.

## Plurals

Plural strings use count-neutral wording because the maintenance tooling exports only English one/other; true few/many forms are a possible later tooling change.

At the pinned source, src/shared/i18n/i18n-plural-family.ts:27-42 fills missing categories from the plugin catalog own other value. src/shared/plugins/plugin-language-pack-i18n-resources.ts:34-39 registers that filled catalog under its real base locale. Thus few/many stay Ukrainian. Preserve count in one because Ukrainian uses it for 1, 21, 31 and 101. Where English omits count, use neutral wording and add count when appropriate; config/scripts/locale-catalog/locale-plural-forms.mjs:46-61 permits it. Review every plural family at 1, 2, 5, 11, 21, 22 and 25; other wording must also work at 0 and 12–14.

## Publication

Commit plugin files first, then generate release metadata with release-entry.mjs --write and commit the catalog. Keep the PR a draft; publication requires separate approval. Retain the same engine floor as Italian, >=1.4.246.

Only validation automatically invoked inside the authoring runner and release generator runs locally. Standalone validators, check-catalog and test suites run in GitHub CI; any Linux testing must use Omarchy. Scripts and the Vietnamese and Italian files remain unchanged.

## Coverage and review

The first pack includes 26526 of 29493 source keys (2667677 bytes / 2.544 MiB). The 2967 omitted keys fall back to English: 2,948 protected keys, listed in omitted-protected.json, and 19 other rows left out after unconfirmed rewrites or final authoring validation. Missing rows are retried by future exports. Technical terms and product names remain English according to glossary.json.

Every source batch received independent blind review; skipped-row retries used fresh translation, review and confirmation sessions. All 722 consistency groups were settled by caller; 603 corrections were confirmed. The separate risky reading covered 5,229 unprotected rows with caller file-and-line evidence; 153 corrections were confirmed. Protected copy was not translated for shipping. No external community translations were reused.

The final caller-based retained-English audit confirmed eight further corrections, while preserving exact commands, tool identifiers and keyboard keys. A separate keyword reading and fresh confirmation corrected 63 single-word search keywords; ordinary prose labels retain natural Ukrainian phrasing.

## v1.4.324 update

The incremental export has 3,172 rows, including 2,951 protected rows omitted. Separate translation, blind review and risky reading cover the unprotected changes and previous skips. The authoring merge includes 219 reviewed rows and leaves two unprotected rows in English. Current catalog: 26683 entries, 2699854 bytes. One previously protected key remains omitted conservatively even though the new host permits it. Existing translations and glossary policy are preserved.

## v1.4.326 update

Target caught up directly from v1.4.324. Settled source-identical Astra work is retained; remaining rows use Gemini Neon High in separate translation, blind review, confirmation and risky-reading sessions. Protected rows are excluded before model calls and omitted at assembly using the full v1.4.326 protection inventory. Four compact batches map original source ids back to 35 canonical windows, all strictly checked before the maintained merge. There are 27008 shipped entries; 2991 protected and 5 other keys remain English. Existing artwork, glossary and engine floor are preserved. No local standalone tests or release generation ran; catalog generation and checks run in hosted CI.

## v1.4.327 update

Source: v1.4.327, commit 34283ef696c52425cdcc9b72a966585890ca8aef. Pinned host policy supplies the full protected list, including Muse identity and the worktree context-menu protected key; zero protected keys ship. Two compact unprotected batches received fresh Neon High translation, blind review, confirmation and separate risky reading. All canonical windows passed maintained checks before merge. Current coverage: 27150 of 30244, 3091 protected omissions and 3 other English fallbacks. No local tests or catalog generation ran.

## Threads terminology

Use тред (view title «Треди») for the Orca Threads view and its thread rows, with Ukrainian case and agreement. Messaging threads in Slack, Teams and email use гілка. Use сеанс for session, including session-history and incomplete-list copy. Caller-based correction reviewed and separately confirmed; glossary policy file unchanged.

## v1.4.328 update

Source: v1.4.328, commit 4f816346f01766765b7f5898dac160e3fed0160a. Full pinned host policy supplies 3409 protected omissions; zero protected keys ship. Four compact batches cover 252 unprotected new, changed and retried rows, with independent translation, blind review, fresh confirmation and separate risky reading, followed by a caller/glossary correction pass. Protected button names stay English in help text when the buttons stay English. All 37 rebuilt canonical windows pass the unchanged maintained row and plural checks before merge. Current coverage: 27216 of 30629 source keys; 4 unprotected English fallbacks are recorded for retry. Technical argument tokens remain exact. Existing Chat UI terminology, glossary, register, count-neutral plurals, engine floor, artwork and contributor credit are preserved. No local tests, standalone validators or catalog generation ran; release metadata is generated in hosted CI.

## v1.4.329 update

Source: v1.4.329, commit 5295be1d143c49f3fa2756b27820b05b69a9fdff. Full pinned host policy supplies 3414 protected omissions; zero protected keys ship (11 newly protected translations removed, 11 unblocked keys and 4 prior fallbacks retried). Two compact batches cover 179 unprotected new, changed and retried rows, plus a 10-row small-fixes batch updating `hostCopy.branchSwitchFailed` and 9 older Git-branch rows from «гілка» to English `branch` and a 2-row corrective pass settling `components.settings.nativeChat.mcpAppsCopy` and `workspaceDeletion.branchRefusal.unverified`, each with fresh `gemini-4-neon-high` translation, blind review, confirmation and risky reading. Moved Settings paths match exact pack labels; protected labels (`Show app`, `Exported file`) stay English in referencing sentences; CLI login terms are unified across account copy. All 36 rebuilt canonical windows pass the unchanged maintained row and plural checks before merge. Current coverage: 27258 of 30673 source keys; 1 unprotected English fallback (`bots.discord.connection.removeSharedNote`) is recorded for retry. Existing glossary, register, count-neutral plurals, engine floor, artwork and contributor credit are preserved. No local tests, standalone validators or catalog generation ran; release metadata is generated in hosted CI.

## v1.4.330 update

Source: v1.4.330, commit 7ab6a84d2861e2ce12952b36a4c42b488b8d8674. Full pinned host policy supplies 3527 protected omissions; zero protected keys ship (10 newly protected translations removed, 49 retired catalog keys removed, and 2 retried rows processed: `bots.discord.connection.removeSharedNote` and newly unblocked `bots.lark.manual.copyPairingCode`). Four compact batches cover 361 unprotected new, changed and retried rows, each with fresh `gemini-4-neon-high` translation, blind review, confirmation and separate risky reading covering deletion, access/sharing, and sign-in copy. Count-neutral `needsYouCount` / `aggregateNeedsYou` plurals and all referenced Settings paths and UI labels match the rendered pack. All 39 rebuilt canonical windows pass the unchanged maintained row and plural checks before merge. Current coverage: 27540 of 31071 source keys (2,812,009 bytes); 4 unprotected English fallbacks are recorded for retry. Existing glossary, register, count-neutral plurals, engine floor, artwork and contributor credit are preserved; release metadata is generated and validated in hosted CI.
