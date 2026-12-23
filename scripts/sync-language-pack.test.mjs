import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { changedRows, checkRows, checkPlurals, mergeCatalog, validateMerge } from './sync-language-pack.mjs'
const orca = process.env.ORCA_DIR
if (!orca) throw new Error('Set ORCA_DIR')
const { loadRepoTypeScriptModules } = await import(
  pathToFileURL(path.join(orca, 'config/scripts/plugin-authoring/generated-contracts/plugin-schema-module-loader.mjs'))
)
const { policy } = loadRepoTypeScriptModules({
  policy: 'src/shared/plugins/languages/plugin-translation-string-policy.ts',
})
const forms = await import(pathToFileURL(path.join(orca, 'config/scripts/locale-catalog/locale-plural-forms.mjs')))
const api = { ...policy, ...forms }
const glossary = { forbiddenWords: ['browser', 'Hãy'] }
const locked = (key) => key === 'permission'
test('added, changed, unchanged and retired keys; merge prunes retired keys', () => {
  const old = { changed: 'Before', same: 'Same', retired: 'Gone' }
  const english = { changed: 'After', same: 'Same', added: 'New', permission: 'Allow' }
  const translations = { changed: 'old translation', same: 'retained', retired: 'discard' }
  const rows = changedRows(old, english, translations, locked)
  assert.deepEqual(
    rows.map((row) => row.key),
    ['added', 'changed', 'permission'],
  )
  assert.equal(rows[1].oldTranslation, 'old translation')
  assert.equal(rows[2].locked, true)
  assert.deepEqual(
    mergeCatalog(
      translations,
      english,
      rows.map((row) => ({ ...row, translation: row.key })),
    ),
    { changed: 'changed', same: 'retained', added: 'added', permission: 'permission' },
  )
})
test('one changed plural exports its whole family; locale-specific completeness', () => {
  const old = { n_one: 'One', n_other: 'Many' }
  const rows = changedRows(old, { ...old, n_other: 'More' }, { n_one: 'a', n_other: 'b' }, locked)
  assert.equal(rows.length, 2)
  assert.doesNotThrow(() => checkPlurals(rows, 'vi'))
  assert.throws(() => checkPlurals([{ key: 'n_one' }], 'vi'), /plural/)
  assert.throws(() => checkPlurals(rows, 'ru'), /plural/)
})
const expected = [{ id: 1, key: 'greeting', english: '<b>Hello {{name}}</b>', locked: false }]
test('Italian requires English family forms; host fills optional many from other', () => {
  const source = [{ key: 'count_one' }, { key: 'count_other' }]
  assert.doesNotThrow(() => checkPlurals(source, 'it', source))
  assert.throws(() => checkPlurals(source.slice(0, 1), 'it', source), /plural/)
  const withMany = [...source, { key: 'count_many' }]
  assert.throws(() => checkPlurals(source, 'it', withMany), /plural/)
  assert.doesNotThrow(() => checkPlurals(withMany, 'it', withMany))
  assert.doesNotThrow(() => checkPlurals(source, 'vi', source))
})
const translated = (translation) => [{ ...expected[0], translation }]
test('ids and immutable source fields must be complete', () => {
  assert.throws(() => checkRows(expected, [], glossary, api), /ids/)
  assert.throws(() => checkRows(expected, [{ ...translated('a')[0], id: 2 }], glossary, api), /id/)
  assert.throws(() => checkRows(expected, [{ ...translated('a')[0], english: 'altered' }], glossary, api), /source/)
})
test('damaged placeholders and tags fail; intact text passes', () => {
  assert.throws(() => checkRows(expected, translated('<b>Xin chào {{wrong}}</b>'), glossary, api), /Placeholders/)
  assert.throws(() => checkRows(expected, translated('Xin chào {{name}}'), glossary, api), /Tags/)
  assert.doesNotThrow(() => checkRows(expected, translated('<b>Xin chào {{name}}</b>'), glossary, api))
})
test('review cannot introduce a repeated placeholder', () => {
  const row = { id: 1, key: 'bot', english: 'Message {{name}}', locked: false }
  assert.throws(
    () => checkRows([row], [{ ...row, translation: '{{name}} gửi {{name}}' }], { forbiddenWords: [] }, api),
    /Placeholders/,
  )
})

test('host length policy and clear glossary words fail', () => {
  assert.throws(() => checkRows(expected, translated(`<b>${'a'.repeat(300)} {{name}}</b>`), glossary, api), /exceeds/)
  assert.throws(() => checkRows(expected, translated('<b>browser {{name}}</b>'), glossary, api), /Glossary/)
})

test('removal-only updates prune retired keys without new translations', () => {
  assert.deepEqual(
    changedRows({ retired: 'Gone', same: 'Same' }, { same: 'Same' }, { retired: 'x', same: 'y' }, locked),
    [],
  )
  assert.deepEqual(mergeCatalog({ retired: 'x', same: 'y' }, { same: 'Same' }, []), { same: 'y' })
})

test('forbidden product word exception is restricted to its exact key', () => {
  const row = { id: 1, key: 'product', english: 'Browser', locked: false }
  const rules = { forbiddenWords: ['browser'], exceptions: { product: ['browser'] } }
  assert.doesNotThrow(() => checkRows([row], [{ ...row, translation: 'Browser' }], rules, api))
  assert.throws(
    () => checkRows([{ ...row, key: 'other' }], [{ ...row, key: 'other', translation: 'Browser' }], rules, api),
    /Glossary/,
  )
})

test('workspace and tab stay English, search keywords stay lowercase', () => {
  const rules = { forbiddenWords: ['không gian làm việc', 'máy chủ'], requiredEnglish: ['workspace', 'tab'] }
  for (const english of ['workspace', 'tabs']) {
    const row = { id: 1, key: 'label', english, locked: false }
    assert.throws(() => checkRows([row], [{ ...row, translation: 'khung' }], rules, api), /Retained/)
    assert.doesNotThrow(() =>
      checkRows([row], [{ ...row, translation: english === 'tabs' ? 'các tab' : 'workspace' }], rules, api),
    )
  }
  const row = { id: 1, key: 'settings.search.sample', english: 'sample', locked: false }
  assert.throws(() => checkRows([row], [{ ...row, translation: 'Sample' }], rules, api), /Lowercase/)
  const keyword = { ...row, key: 'accounts.keyword.sample' }
  assert.throws(() => checkRows([keyword], [{ ...keyword, translation: 'Sample' }], rules, api), /Lowercase/)
})

test('literal Orca CLI command names remain English outside backticks', () => {
  const row = { id: 1, key: 'help', english: 'Run orca browser identity set', locked: false }
  assert.doesNotThrow(() =>
    checkRows([row], [{ ...row, translation: 'Chạy orca browser identity set' }], { forbiddenWords: ['browser'] }, api),
  )
  assert.throws(
    () =>
      checkRows(
        [row],
        [{ ...row, translation: 'browser: chạy orca browser identity set' }],
        { forbiddenWords: ['browser'] },
        api,
      ),
    /Glossary/,
  )
})

test('retained English rules inspect prose rather than placeholders or commands', () => {
  const rules = { forbiddenWords: [], requiredEnglish: ['workspace', 'tab'] }
  for (const english of ['{{name}}: {{workspaces}}', '`tabs`', 'orca workspaces list']) {
    const row = { id: 1, key: 'hint', english, locked: false }
    assert.doesNotThrow(() => checkRows([row], [{ ...row, translation: english }], rules, api))
  }
})

test('merge refuses unreviewed, stale and incomplete files; skipped rows are omitted', () => {
  const expected = [
      { id: 1, key: 'a' },
      { id: 2, key: 'b' },
    ],
    pins = { locale: 'vi', source: { commit: 'new' }, baseline: { commit: 'old' } }
  const input = { ...pins, reviewed: true, confirmedBy: 'fixture independent check', rows: expected }
  assert.throws(() => validateMerge([{ ...input, reviewed: false }], expected, pins), /review/)
  assert.throws(() => validateMerge([{ ...input, source: { commit: 'wrong' } }], expected, pins), /pins/)
  assert.throws(() => validateMerge([{ ...input, rows: [expected[0]] }], expected, pins), /Incomplete/)
  assert.deepEqual(
    validateMerge([{ ...input, skipped: [{ id: 2, reason: 'not confirmed' }] }], expected, pins).skippedKeys,
    ['b'],
  )
})
test('single brace placeholders, lost edge spaces and multiple glossary faults fail', () => {
  const row = { id: 1, key: 'a', english: ' Open {host} using ${file} ', locked: false }
  assert.throws(
    () => checkRows([row], [{ ...row, translation: 'Mở {máy} dùng ${tệp}' }], { forbiddenWords: [] }, api),
    /Single-brace.*Lost edge space/,
  )
  const plain = { id: 1, key: 'a', english: 'one', locked: false }
  assert.throws(
    () =>
      checkRows(
        [plain],
        [{ ...plain, translation: 'browser profile' }],
        { forbiddenWords: ['browser', 'profile'] },
        api,
      ),
    /browser.*profile/,
  )
})

test('skipping a plural form clears all old family translations', () => {
  const expected = [
      { id: 1, key: 'n_one' },
      { id: 2, key: 'n_other' },
    ],
    pins = { locale: 'vi', source: { commit: 'new' }, baseline: { commit: 'old' } }
  const merged = validateMerge(
    [{ ...pins, reviewed: true, confirmedBy: 'fixture check', rows: expected, skipped: [{ id: 2, reason: 'bad' }] }],
    expected,
    pins,
  )
  assert.deepEqual(
    mergeCatalog(
      { n_one: 'old one', n_other: 'old other', keep: 'retained' },
      { n_one: 'One', n_other: 'Other', keep: 'Keep' },
      merged.rows,
      merged.skippedKeys,
    ),
    { keep: 'retained' },
  )
  assert.throws(() => validateMerge([{ ...pins, reviewed: true, rows: expected }], expected, pins), /confirmedBy/)
})

test('code and file names preserve exact spelling', () => {
  const row = { id: 1, key: 'x', english: 'pairingCode projectRoot pet.json', locked: false }
  assert.throws(
    () => checkRows([row], [{ ...row, translation: 'PairingCode ProjectRoot Pet.json' }], { forbiddenWords: [] }, api),
    /Code\/file spelling/,
  )
  assert.doesNotThrow(() =>
    checkRows(
      [row],
      [{ ...row, translation: 'pairingCode projectRoot pet.json không hợp lệ' }],
      { forbiddenWords: [] },
      api,
    ),
  )
})
