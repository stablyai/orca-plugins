import assert from 'node:assert/strict'
import test from 'node:test'
import { createStore } from '../panel/store.js'

const memory = () => {
  const items = new Map()
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) }
}

/** An Orca with `count` runs a minute apart, newest at `newest`, answered 100 at a time. */
function history() {
  const runs = []
  const asked = []
  const orcaFails = new Set()
  return {
    runs,
    asked,
    fails: orcaFails,
    add(from, to) {
      for (let n = from; n < to; n++) runs.unshift([`r${n}`, 'a', n * 60_000, 'completed', 'a'])
    },
    async request(name, input) {
      if (name === 'automations') return { text: '[{"id":"a","on":true}]', next: null }
      if (name === 'bots') return '[]'
      asked.push(input.cursor ?? 'newest')
      await this?.before?.()
      if (orcaFails.has(asked.length)) throw new Error('down')
      const from = input.cursor ? runs.findIndex((run) => `${run[2]}:${run[0]}` === input.cursor) + 1 : 0
      const page = runs.slice(from, from + 100)
      const last = page.at(-1)
      return JSON.stringify({ runs: page, next: from + 100 < runs.length ? `${last[2]}:${last[0]}` : null })
    }
  }
}

const open = (orca, storage) => createStore({ request: (...args) => orca.request(...args), storage, later: (save) => save() })

test('reads one page at first, and older ones only when asked', async () => {
  const orca = history()
  orca.add(0, 350)
  const store = open(orca, memory())
  await store.syncRuns()
  assert.equal(store.state.rows.length, 100)
  assert.equal(store.covers(300 * 60_000), true)
  assert.equal(store.covers(0), false)
  await store.extendTo(120 * 60_000)
  assert.equal(store.state.rows.length, 300)
  await store.extendTo(0)
  assert.deepEqual([store.state.rows.length, store.covers(0), orca.asked.length], [350, true, 4])
})

test('opens from the saved copy and then reads only what is new', async () => {
  const orca = history()
  orca.add(0, 350)
  const storage = memory()
  const before = open(orca, storage)
  await before.syncAutomations()
  await before.syncRuns()
  await before.extendTo(120 * 60_000)
  orca.add(350, 360)
  orca.asked.length = 0
  const store = open(orca, storage)
  assert.equal(store.restore(), true)
  assert.equal(store.state.rows.length, 300)
  await store.syncRuns()
  assert.deepEqual([store.state.rows.length, orca.asked], [310, ['newest']])
  assert.equal(store.covers(150 * 60_000), true)
})

test('catches up across several pages without leaving a hole', async () => {
  const orca = history()
  orca.add(0, 120)
  const store = open(orca, memory())
  await store.syncRuns()
  orca.add(120, 400)
  await store.syncRuns()
  assert.equal(store.state.rows.length, 400 - 20)
})

test('starts over when the gap is too long to catch up on', async () => {
  const orca = history()
  orca.add(0, 100)
  const store = open(orca, memory())
  await store.syncRuns()
  orca.add(100, 2000)
  await store.syncRuns()
  assert.equal(store.state.rows.length, 600)
  assert.equal(store.covers(1350 * 60_000), false)
})

test('a finished run replaces its running row', async () => {
  const orca = history()
  orca.add(0, 3)
  orca.runs[0][3] = 'dispatched'
  let draws = 0
  const store = createStore({ request: (...args) => orca.request(...args), storage: memory(), onChange: () => draws++, later: (save) => save() })
  await store.syncRuns()
  await store.syncRuns()
  assert.equal(draws, 1)
  orca.runs[0] = [...orca.runs[0].slice(0, 3), 'completed', 'a']
  await store.syncRuns()
  assert.deepEqual([draws, store.state.rows.at(-1)[3]], [2, 'completed'])
})

test('a long history is saved in part, and the rest read again', async () => {
  const orca = history()
  for (let n = 0; n < 5400; n++) orca.runs.unshift([`r${n}`, 'a', n * 1_200_000, 'completed', 'a'])
  const storage = memory()
  const before = open(orca, storage)
  await before.syncAutomations()
  await before.syncRuns()
  await before.extendTo(0)
  const store = open(orca, storage)
  store.restore()
  assert.equal(store.state.rows.length, 5000)
  assert.equal(store.covers(0), false)
  await store.extendTo(0)
  assert.equal(store.state.rows.length, 5400)
})

test('blocked or broken storage only costs the instant start', async () => {
  const blocked = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') } }
  const orca = history()
  orca.add(0, 5)
  for (const storage of [blocked, { getItem: () => '{"automations":"[', setItem() {} }]) {
    const store = open(orca, storage)
    assert.equal(store.restore(), false)
    await store.syncRuns()
    assert.equal(store.state.rows.length, 5)
  }
})

test('a catch-up that fails midway leaves no hole', async () => {
  const orca = history()
  orca.add(0, 100)
  const storage = memory()
  const store = open(orca, storage)
  await store.syncAutomations()
  await store.syncRuns()
  orca.add(100, 400)
  orca.fails.add(3)
  await assert.rejects(store.syncRuns())
  assert.equal(store.state.rows.length, 100)
  const again = open(orca, storage)
  again.restore()
  await again.syncRuns()
  assert.equal(again.state.rows.length, 400)
})

test('a run that ended while the page was closed is read again', async () => {
  const orca = history()
  orca.runs.push(...Array.from({ length: 5 }, (_, n) => [`r${n}`, 'a', Date.now() - n * 60_000, 'completed', 'a']))
  orca.runs[4][3] = 'dispatched'
  const store = open(orca, memory())
  await store.syncRuns()
  orca.runs[4] = [...orca.runs[4].slice(0, 3), 'dispatch_failed', 'a', 'Broke']
  orca.runs.unshift(...Array.from({ length: 120 }, (_, n) => [`n${n}`, 'a', Date.now() + (120 - n) * 1000, 'completed', 'a']))
  await store.syncRuns()
  assert.equal(store.state.rows.find(([id]) => id === 'r4')[3], 'dispatch_failed')
})

test('starting over drops an older page that was still on its way', async () => {
  const orca = history()
  orca.add(0, 300)
  const store = open(orca, memory())
  await store.syncRuns()
  let release
  orca.before = () => new Promise((resolve) => (release = resolve))
  const older = store.extendTo(0)
  orca.before = null
  orca.add(300, 2000)
  await store.syncRuns()
  release()
  await older
  assert.equal(store.state.rows.length, 2000)
})

test('a list too long for one answer is read in parts', async () => {
  const parts = ['[{"id":"a"},{"id":"b"}]', '[{"id":"c"}]']
  const store = createStore({ request: async (_name, { from }) => ({ text: parts[from], next: from ? null : 1 }), storage: memory() })
  await store.syncAutomations()
  assert.deepEqual([...store.state.automations.keys()], ['a', 'b', 'c'])
})
