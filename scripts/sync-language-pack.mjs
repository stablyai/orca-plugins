// ORCA_DIR=<trusted checkout with dependencies> node scripts/sync-language-pack.mjs
// export <locale> <stable-tag> <output-dir> | check <locale> <file> | merge <locale> <files...>
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { requireConfirmation } from './translate-language-pack.mjs'

const root = path.resolve(import.meta.dirname, '..')
const englishPath = 'src/renderer/src/i18n/locales/en.json'
const plural = /_(zero|one|two|few|many|other)$/
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const write = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
const fail = (message) => {
  throw new Error(message)
}
export function flatten(tree, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(tree)) {
    const full = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out[full] = value
    else flatten(value, full, out)
  }
  return out
}
export function nest(entries) {
  const result = {}
  for (const [key, value] of Object.entries(entries)) {
    const parts = key.split('.')
    let node = result
    for (const part of parts.slice(0, -1)) {
      if (['__proto__', 'constructor', 'prototype'].includes(part)) fail('Unsafe key')
      node = node[part] ??= {}
    }
    const leaf = parts.at(-1)
    if (['__proto__', 'constructor', 'prototype'].includes(leaf)) fail('Unsafe key')
    node[leaf] = value
  }
  return result
}
export function changedRows(oldEnglish, english, translations, locked) {
  const changed = new Set(
    Object.keys(english).filter((key) => !(key in translations) || oldEnglish[key] !== english[key]),
  )
  const families = new Set([...changed].filter((key) => plural.test(key)).map((key) => key.replace(plural, '')))
  return Object.keys(english)
    .sort()
    .filter((key) => changed.has(key) || (plural.test(key) && families.has(key.replace(plural, ''))))
    .map((key, index) => ({
      id: index + 1,
      key,
      english: english[key],
      locked: locked(key),
      ...(key in translations && oldEnglish[key] !== english[key] ? { oldTranslation: translations[key] } : {}),
    }))
}
const tokens = (text, regex) => (text.match(regex) ?? []).sort()
const readable = (text) => text.replace(/\{\{[^}]*\}\}|`[^`]*`|<[^>]*>|https?:\/\/\S+|\borca [a-z][a-z-]*/g, ' ')
export function checkRows(expected, rows, rules, api) {
  if (!Array.isArray(rows) || rows.length !== expected.length) fail('Incomplete ids')
  const byId = new Map(expected.map((row) => [row.id, row]))
  const seen = new Set()
  for (const row of rows) {
    const original = byId.get(row.id)
    if (!original || seen.has(row.id)) fail('Unknown or duplicate id')
    seen.add(row.id)
    for (const field of ['key', 'english', 'locked', 'oldTranslation']) {
      if (row[field] !== original[field]) fail(`Changed source: ${row.id} ${field}`)
    }
    if (typeof row.translation !== 'string' || !row.translation.trim()) fail(`Missing translation: ${row.key}`)
    const issues = []
    const names = new Set(
      row.english.match(
        /\b[a-z]+(?:[A-Z][A-Za-z0-9]*)+\b|\b[A-Za-z_][\w-]*\.(?:json|ya?ml|toml|[cm]?js|tsx?|jsx|md|txt|sh|html|css|exe)\b/g,
      ) ?? [],
    )
    for (const name of names)
      if (!row.translation.includes(name)) issues.push(`Code/file spelling: ${row.key}: ${name}`)
    if (
      JSON.stringify(tokens(row.english, /(?<!\{)\$?\{[^{}]+\}(?!\})/g)) !==
      JSON.stringify(tokens(row.translation, /(?<!\{)\$?\{[^{}]+\}(?!\})/g))
    )
      issues.push(`Single-brace placeholders: ${row.key}`)
    for (const edge of ['^ +', ' +$'])
      if (
        (row.english.match(new RegExp(edge))?.[0].length ?? 0) >
        (row.translation.match(new RegExp(edge))?.[0].length ?? 0)
      )
        issues.push(`Lost edge space: ${row.key}`)
    if (
      !api.interpolationVariablesMatch(
        row.key,
        tokens(row.english, /\{\{[^}]+\}\}/g),
        tokens(row.translation, /\{\{[^}]+\}\}/g),
      )
    )
      issues.push(`Placeholders: ${row.key}`)
    if (
      JSON.stringify(row.english.match(/<\/?[A-Za-z][^>]*>/g) ?? []) !==
      JSON.stringify(row.translation.match(/<\/?[A-Za-z][^>]*>/g) ?? [])
    )
      issues.push(`Tags: ${row.key}`)
    const problem = api.pluginTranslationStringProblem(row.key, row.translation, () => row.english)
    if (problem) issues.push(problem)
    const copy = readable(row.translation)
    for (const term of rules.requiredEnglish ?? []) {
      if (
        new RegExp(`\\b${term}s?\\b`, 'i').test(readable(row.english)) &&
        !new RegExp(`\\b${term}\\b`, 'i').test(copy)
      )
        issues.push(`Retained English: ${row.key}: ${term}`)
    }
    if (
      /\.(?:search|keywords?)\./.test(row.key) &&
      /^[a-z]+$/.test(row.english) &&
      row.translation !== row.translation.toLowerCase()
    )
      issues.push(`Lowercase search keyword: ${row.key}`)
    for (const word of rules.forbiddenWords) {
      if (rules.exceptions?.[row.key]?.includes(word)) continue
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'iu').test(copy)) {
        issues.push(`Glossary: ${row.key}: ${word}`)
      }
    }
    if (issues.length) fail(issues.join('; '))
  }
}
export function checkPlurals(rows, locale, sourceRows) {
  const keys = new Set(rows.map((row) => row.key))
  const sourceKeys = sourceRows && new Set(sourceRows.map((row) => row.key))
  for (const key of keys) {
    if (!plural.test(key)) continue
    for (const category of new Intl.PluralRules(locale).resolvedOptions().pluralCategories) {
      // The host fills CLDR forms absent from English from the translated _other.
      if (sourceKeys && !sourceKeys.has(key.replace(plural, `_${category}`))) continue
      if (!keys.has(key.replace(plural, `_${category}`))) fail(`Missing plural family: ${key}`)
    }
  }
}
export function mergeCatalog(translations, english, reviewed, skippedKeys = []) {
  const omitted = new Set(skippedKeys)
  const merged = Object.fromEntries(Object.entries(translations).filter(([key]) => key in english && !omitted.has(key)))
  for (const row of reviewed) merged[row.key] = row.translation
  return nest(merged)
}
export function validateMerge(inputs, expected, pins) {
  const all = [],
    skipped = new Set()
  for (const input of inputs) {
    if (input.reviewed !== true) fail('Independent review required')
    requireConfirmation(input)
    for (const field of ['locale', 'source', 'baseline'])
      if (JSON.stringify(input[field]) !== JSON.stringify(pins[field])) fail('Stale or inconsistent source pins')
    for (const item of input.skipped ?? []) {
      if (!input.rows.some((row) => row.id === item.id) || typeof item.reason !== 'string' || !item.reason.trim())
        fail('Invalid skipped id or reason')
      skipped.add(item.id)
    }
    all.push(...input.rows)
  }
  const families = new Set(
    expected.filter((row) => skipped.has(row.id) && plural.test(row.key)).map((row) => row.key.replace(plural, '')),
  )
  for (const row of expected) if (plural.test(row.key) && families.has(row.key.replace(plural, ''))) skipped.add(row.id)
  const originals = new Map(expected.map((row) => [row.id, row]))
  for (const row of all)
    for (const field of ['key', 'english', 'locked', 'oldTranslation'])
      if (row[field] !== originals.get(row.id)?.[field]) fail('Changed merge source')
  const ids = new Set(expected.map((row) => row.id))
  if (
    all.length !== expected.length ||
    new Set(all.map((row) => row.id)).size !== expected.length ||
    all.some((row) => !ids.has(row.id))
  )
    fail('Incomplete merge ids')
  return {
    rows: all.filter((row) => !skipped.has(row.id)),
    expected: expected.filter((row) => !skipped.has(row.id)),
    skippedKeys: expected.filter((row) => skipped.has(row.id)).map((row) => row.key),
  }
}
async function main() {
  const [command, locale, ...args] = process.argv.slice(2)
  if (!['export', 'check', 'merge'].includes(command) || !/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/.test(locale ?? '')) {
    fail('Usage: export <locale> <tag> <out> | check <locale> <file> | merge <locale> <files...>')
  }
  const orca = process.env.ORCA_DIR
  if (!orca) fail('Set ORCA_DIR to a trusted Orca checkout with dependencies')
  const git = (...parts) =>
    execFileSync('git', ['-C', orca, ...parts], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim()
  const maintenance = path.join(root, 'maintenance', locale)
  const baseline = read(path.join(maintenance, 'source.json'))
  const glossary = read(path.join(maintenance, 'glossary.json'))
  const plugins = readdirSync(path.join(root, 'plugins')).map((name) => path.join(root, 'plugins', name))
  const directory = plugins.find(
    (dir) =>
      existsSync(path.join(dir, 'orca-plugin.json')) &&
      read(path.join(dir, 'orca-plugin.json')).contributes?.languagePacks?.some((pack) => pack.locale === locale),
  )
  if (!directory) fail(`No plugin for ${locale}`)
  const pack = read(path.join(directory, 'orca-plugin.json')).contributes.languagePacks.find(
    (item) => item.locale === locale,
  )
  const catalogPath = path.join(directory, pack.path)
  const translations = flatten(read(catalogPath))
  const loader = await import(
    pathToFileURL(
      path.join(orca, 'config/scripts/plugin-authoring/generated-contracts/plugin-schema-module-loader.mjs'),
    )
  )
  const modules = loader.loadRepoTypeScriptModules({
    artifact: 'src/shared/plugins/artifacts/plugin-language-pack-artifact.ts',
    policy: 'src/shared/plugins/languages/plugin-translation-string-policy.ts',
  })
  const forms = await import(pathToFileURL(path.join(orca, 'config/scripts/locale-catalog/locale-plural-forms.mjs')))
  const api = { ...modules.policy, ...forms }
  const oldEnglish = flatten(JSON.parse(git('show', `${baseline.commit}:${englishPath}`)))
  const inputFiles = command === 'export' ? [] : args.filter((arg) => arg !== '--json').map(read)
  if (command !== 'export' && !inputFiles.length) fail('Supply batch files')
  const tag = command === 'export' ? args[0] : inputFiles[0].source.tag
  if (!/^v\d+\.\d+\.\d+$/.test(tag ?? '')) fail('Use a stable release tag')
  const commit = git('rev-parse', `${tag}^{commit}`)
  const source = { tag, commit }
  const english = flatten(JSON.parse(git('show', `${commit}:${englishPath}`)))
  const expected = changedRows(oldEnglish, english, translations, modules.artifact.isProtectedPluginTranslationPath)
  if (command === 'export') {
    if (!args[1]) fail('Supply output directory')
    mkdirSync(args[1], { recursive: true })
    if (readdirSync(args[1]).some((file) => /^in-\d+\.json$/.test(file))) fail('Output already contains batches')
    for (let offset = 0; offset < Math.max(1, expected.length); offset += 100) {
      write(path.join(args[1], `in-${String(offset / 100 + 1).padStart(3, '0')}.json`), {
        locale,
        baseline,
        source,
        rows: expected.slice(offset, offset + 100),
      })
    }
    console.log(`${expected.length} texts, ${Math.max(1, Math.ceil(expected.length / 100))} batches; ${tag} ${commit}`)
    return
  }
  const mergedInput = command === 'merge' ? validateMerge(inputFiles, expected, { locale, source, baseline }) : null
  for (const input of inputFiles) {
    if (
      command === 'check' &&
      (input.locale !== locale ||
        JSON.stringify(input.baseline) !== JSON.stringify(baseline) ||
        JSON.stringify(input.source) !== JSON.stringify(source))
    )
      fail('Stale or inconsistent source pins')
    const start = expected.length === 0 && input.rows?.length === 0 ? 0 : input.rows?.[0]?.id - 1
    if (!Number.isInteger(start) || start < 0 || start % 100 !== 0) fail('Invalid batch start')
    if (command === 'check' && args.includes('--json')) {
      const omitted = new Set(
        (input.skipped ?? []).map((item) => {
          if (!input.rows.some((row) => row.id === item.id) || !item.reason?.trim()) fail('Invalid skipped row')
          return item.id
        }),
      )
      const batch = expected.slice(start, start + 100).filter((row) => !omitted.has(row.id))
      const errors = []
      for (const row of batch) {
        try {
          checkRows(
            [row],
            input.rows.filter((item) => item.id === row.id),
            glossary,
            api,
          )
        } catch (error) {
          errors.push({ id: row.id, reason: error.message })
        }
      }
      for (const row of input.rows) {
        if (!omitted.has(row.id) && !batch.some((item) => item.id === row.id))
          errors.push({ id: row.id, reason: 'Unknown id' })
      }
      console.log(JSON.stringify(errors))
      process.exitCode = errors.length ? 1 : 0
      return
    }
    checkRows(
      expected.slice(start, start + 100).filter((row) => !(input.skipped ?? []).some((item) => item.id === row.id)),
      input.rows.filter((row) => !(input.skipped ?? []).some((item) => item.id === row.id)),
      glossary,
      api,
    )
  }
  if (command === 'check') {
    console.log('Batch checks passed')
    return
  }
  checkRows(mergedInput.expected, mergedInput.rows, glossary, api)
  checkPlurals(mergedInput.rows, locale, expected)
  const catalog = mergeCatalog(translations, english, mergedInput.rows, mergedInput.skippedKeys)
  const checked = modules.artifact.checkPluginLanguagePackForAuthoring(
    JSON.stringify(catalog),
    modules.policy.englishSourceLookup(nest(english)),
  )
  if (!checked.ok) fail(checked.error)
  if (Buffer.byteLength(JSON.stringify(catalog, null, 2) + '\n') > 5 * 1024 * 1024) fail('Catalog exceeds 5 MiB')
  write(catalogPath, catalog)
  write(path.join(maintenance, 'source.json'), source)
  console.log(
    `Merged ${mergedInput.rows.length} reviewed texts; skipped ${mergedInput.skippedKeys.length}; removed retired keys`,
  )
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
