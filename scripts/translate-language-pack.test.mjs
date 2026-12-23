import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  command,
  join,
  runBatch,
  applyReview,
  requireIntentionalEnglish,
  requireConfirmation,
} from './translate-language-pack.mjs'

test('join retains authoritative source and refuses incomplete or extra ids', () => {
  const rows = [{ id: 2, key: 'original', english: 'Source', locked: true }]
  assert.deepEqual(join(rows, { 2: 'Text' }), [{ ...rows[0], translation: 'Text' }])
  assert.throws(() => join(rows, {}), /ids/)
  assert.throws(() => join(rows, { 2: 'Text', 3: 'Extra' }), /ids/)
})

test('fake command exercises failing-row-only retry, independent review, resume and stale rejection', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'vi-plugin-batches-'))
  try {
    const fake = path.join(directory, 'fake.mjs'),
      file = path.join(directory, 'in-001.json')
    writeFileSync(
      fake,
      `let input=''; for await (const chunk of process.stdin) input+=chunk;
const {stage,rows}=JSON.parse(input);
console.log(JSON.stringify(stage==='confirm'?{ratings:rows.map(row=>({id:row.id,rating:'ok'})),changes:[]}:stage==='review'?{ratings:[{id:1,rating:'ok'},{id:2,rating:'minor'}],changes:[{id:2,rating:'minor',reason:'clearer',text:'reviewed'}]}:
Object.fromEntries(rows.map(row=>[row.id,stage==='repair'?'fixed':row.id===1?'bad':'good']))));`,
    )
    const batch = {
      source: { commit: 'stable' },
      baseline: { commit: 'old' },
      rows: [
        { id: 1, key: 'a', english: 'A', locked: false },
        { id: 2, key: 'b', english: 'B', locked: true },
      ],
    }
    writeFileSync(file, JSON.stringify(batch))
    const calls = []
    const call = async (stage, rows) => {
      calls.push({ stage, ids: rows.map((row) => row.id) })
      const result = await command(process.execPath, [fake], JSON.stringify({ stage, rows }))
      assert.equal(result.code, 0)
      return JSON.parse(result.stdout)
    }
    const check = async (value) =>
      value.rows.filter((row) => row.translation === 'bad').map((row) => ({ id: row.id, reason: 'bad' }))
    assert.equal(await runBatch(file, {}, call, check), 'finished')
    assert.deepEqual(
      calls.map((item) => item.stage),
      ['translate', 'repair', 'review', 'confirm'],
    )
    assert.deepEqual(calls[1].ids, [1])
    const output = JSON.parse(readFileSync(path.join(directory, 'out-001.json')))
    assert.deepEqual(
      output.rows.map((row) => row.translation),
      ['fixed', 'reviewed'],
    )
    assert.equal(output.reviewed, true)
    assert.equal(await runBatch(file, {}, () => assert.fail('resume must skip calls'), check), 'skipped')
    output.source.commit = 'stale'
    writeFileSync(path.join(directory, 'out-001.json'), JSON.stringify(output))
    await assert.rejects(runBatch(file, {}, call, check), /Stale/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('failed repair is bounded and writes explicit skipped ids', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'vi-plugin-batches-'))
  try {
    const file = path.join(directory, 'in-001.json')
    writeFileSync(file, JSON.stringify({ rows: [{ id: 1, key: 'a', english: 'A', locked: false }] }))
    let calls = 0
    const result = await runBatch(
      file,
      {},
      async () => {
        calls++
        return { 1: 'bad' }
      },
      async () => [{ id: 1, reason: 'bad' }],
    )
    assert.equal(calls, 2)
    assert.equal(result.errors.length, 1)
    assert.deepEqual(JSON.parse(readFileSync(path.join(directory, 'out-001.json'))).skipped, [{ id: 1, reason: 'bad' }])
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('every review id and every non-ok correction are required', () => {
  const rows = [
    { id: 1, translation: 'a' },
    { id: 2, translation: 'b' },
  ]
  assert.throws(() => applyReview(rows, { ratings: [{ id: 1, rating: 'ok' }], changes: [] }), /ids/)
  assert.throws(
    () =>
      applyReview(rows, {
        ratings: [
          { id: 1, rating: 'ok' },
          { id: 2, rating: 'minor' },
        ],
        changes: [],
      }),
    /rating/,
  )
  assert.throws(
    () =>
      applyReview(rows, {
        ratings: [
          { id: 1, rating: 'ok' },
          { id: 1, rating: 'ok' },
        ],
        changes: [],
      }),
    /ids/,
  )
})

test('multiword English requires explicit reviewer confirmation', () => {
  const rows = [{ id: 1, english: 'Could not load accounts', translation: 'Could not load accounts' }]
  assert.deepEqual(requireIntentionalEnglish(rows, {}), [{ id: 1, reason: 'Unconfirmed English' }])
  assert.deepEqual(requireIntentionalEnglish(rows, { intentionalEnglish: [1] }), [])
})

test('a failed rewrite is repaired once and independently confirmed before output', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'vi-plugin-batches-'))
  try {
    const file = path.join(directory, 'in-001.json')
    writeFileSync(file, JSON.stringify({ rows: [{ id: 1, key: 'a', english: 'A', locked: false }] }))
    const stages = []
    const call = async (stage) => {
      stages.push(stage)
      if (stage === 'translate') return { 1: 'good' }
      if (stage === 'repair') return { 1: 'fixed' }
      return stage === 'review'
        ? {
            ratings: [{ id: 1, rating: 'minor' }],
            changes: [{ id: 1, rating: 'minor', reason: 'better', text: 'bad' }],
          }
        : {
            ratings: [{ id: 1, rating: 'major' }],
            changes: [{ id: 1, rating: 'major', reason: 'still wrong', text: 'other' }],
          }
    }
    const result = await runBatch(file, {}, call, async (v) =>
      v.rows
        .filter((r) => r.translation === 'bad' && !v.skipped?.some((s) => s.id === r.id))
        .map((r) => ({ id: r.id, reason: 'bad' })),
    )
    assert.deepEqual(stages, ['translate', 'review', 'repair', 'confirm'])
    assert.equal(result.errors[0].id, 1)
    assert.equal(JSON.parse(readFileSync(path.join(directory, 'out-001.json'))).skipped[0].id, 1)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('legacy confirmation is required and skipped rows survive resume', async () => {
  assert.throws(() => requireConfirmation({}), /confirmedBy/)
  assert.doesNotThrow(() => requireConfirmation({ confirmedBy: 'separate fixture review' }))
  const directory = mkdtempSync(path.join(tmpdir(), 'vi-c2-'))
  try {
    const file = path.join(directory, 'in-001.json')
    const input = { rows: [{ id: 1, key: 'a', english: 'Two words', locked: false }] }
    writeFileSync(file, JSON.stringify(input))
    const call = async (stage) =>
      stage === 'translate' ? { 1: 'Two words' } : { ratings: [{ id: 1, rating: 'ok' }], changes: [] }
    const result = await runBatch(file, {}, call, async () => [])
    assert.equal(result.errors[0].reason, 'Unconfirmed English')
    const resumed = await runBatch(
      file,
      {},
      () => assert.fail('must not call model'),
      async () => [],
    )
    assert.deepEqual(resumed, result)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('a stamp cannot override a non-ok new-style confirmation', () => {
  assert.throws(
    () =>
      requireConfirmation({
        confirmedBy: 'separate check',
        rewrittenIds: [1],
        confirmation: { ratings: [{ id: 1, rating: 'minor' }] },
      }),
    /Unconfirmed saved rewrite/,
  )
})
