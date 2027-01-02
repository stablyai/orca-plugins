// The calendar's data and its saved copy. Orca closes a page when the person leaves it, so the copy
// is what makes the next open instant; asking Orca takes half a second or more and happens behind it.
const LISTS = 'bot-calendar:lists:1'
const RUNS = 'bot-calendar:runs:1'
/** Enough for about a month of a busy Orca, in well under 1 MB. */
const SAVED_RUNS = 5000
const DAY = 86_400_000
/** After a long time away, past this many pages the saved runs are dropped rather than caught up to. */
const CATCH_UP_PAGES = 6
/** An unfinished run this much older than the last look is not worth reading back to. */
const UNFINISHED = 6 * 3_600_000
const FINAL = /^(completed|dispatch_failed|skipped_)/

const cursorTime = (cursor) => Number.parseInt(cursor, 10)

export function createStore({ request, storage, onChange = () => {}, later = (fn) => setTimeout(fn, 500) }) {
  const state = { automations: new Map(), bots: [], rows: [], folded: [], ready: false }
  const runs = new Map()
  /** Where each page that was read ended, newest first. Everything newer than the last is known. */
  let marks = []
  let reachedEnd = false
  /** When the newest runs were last read. */
  let syncedAt = 0
  /** Counts the times the runs were started over, so a page asked for before that is dropped. */
  let era = 0
  let automationsText = ''
  let botsText = ''
  let saving = false

  const read = (key) => {
    try {
      return JSON.parse(storage.getItem(key))
    } catch {
      return null
    }
  }

  const index = () => {
    state.rows = [...runs.values()].sort((a, b) => a[2] - b[2])
    state.folded = state.rows.filter((row) => row[6])
  }

  const setAutomations = (text) => {
    if (text === automationsText) return false
    automationsText = text
    state.automations = new Map(JSON.parse(text).map((automation) => [automation.id, automation]))
    return true
  }

  const setBots = (text) => {
    if (text === botsText) return false
    botsText = text
    state.bots = JSON.parse(text)
    return true
  }

  const save = () => {
    saving = false
    const newest = state.rows.slice(-SAVED_RUNS)
    const cut = state.rows.length > SAVED_RUNS ? newest[0][2] + DAY : 0
    const kept = marks.filter((mark) => cursorTime(mark) >= cut)
    try {
      storage.setItem(LISTS, JSON.stringify({ automations: automationsText, bots: botsText }))
      // Without a mark to go on from, a cut copy would look complete when it isn't.
      if (!cut || kept.length) {
        storage.setItem(RUNS, JSON.stringify({ rows: newest, marks: kept.slice(-1), end: !cut && reachedEnd, syncedAt }))
      }
    } catch {
      // Full or blocked storage only costs the instant start.
    }
  }

  const changed = () => {
    onChange()
    if (!saving) {
      saving = true
      later(save)
    }
  }

  /** Adds runs, and says whether anything is new. */
  const add = (page) => {
    let isNew = false
    for (const row of page) {
      const known = runs.get(row[0])
      if (!known || known[3] !== row[3] || known[5] !== row[5] || known[6] !== row[6]) {
        runs.set(row[0], row)
        isNew = true
      }
    }
    if (isNew) index()
    return isNew
  }

  const readPage = async (cursor, signal) => JSON.parse(await request('runs', cursor ? { cursor } : {}, { signal }))

  /** How far back to read again: to the oldest run that may have ended or gone on since. */
  const settleFrom = (deep) => {
    const since = syncedAt - UNFINISHED
    const open = state.rows.find((row) => row[2] >= since && !FINAL.test(row[3]))
    const folded = deep ? state.folded.find((row) => row[6] >= since) : null
    return Math.min(open?.[2] ?? Infinity, folded?.[2] ?? Infinity)
  }

  return {
    state,

    /** The saved copy, read at once. False when there is none. */
    restore() {
      const lists = read(LISTS)
      if (!lists?.automations) return false
      try {
        setAutomations(lists.automations)
        if (lists.bots) setBots(lists.bots)
        const saved = read(RUNS)
        for (const row of saved?.rows ?? []) runs.set(row[0], row)
        marks = saved?.marks ?? []
        reachedEnd = saved?.end === true
        syncedAt = saved?.syncedAt ?? 0
        index()
        state.ready = true
        return true
      } catch {
        return false
      }
    },

    async syncAutomations() {
      const parts = []
      for (let from = 0; from !== null; ) {
        const { text, next } = await request('automations', { from })
        parts.push(text.slice(1, -1))
        from = next
      }
      const isNew = setAutomations(`[${parts.filter(Boolean).join(',')}]`)
      const first = !state.ready
      state.ready = true
      if (isNew || first) changed()
    },

    async syncBots() {
      if (setBots(await request('bots', {}))) changed()
    },

    /**
     * The newest runs, back to the ones already known, and with `deep` to any skip that may have
     * happened again. Nothing is kept until they join up, so a failure midway leaves no hole.
     */
    async syncRuns({ deep = false } = {}) {
      const before = runs.size
      const back = settleFrom(deep)
      const startedAt = Date.now()
      const held = []
      const ends = []
      let cursor = null
      let joined = false
      for (let page = 0; page < (before ? CATCH_UP_PAGES : 1); page++) {
        const answer = await readPage(cursor)
        joined ||= answer.runs.some((row) => runs.has(row[0]))
        held.push(...answer.runs)
        cursor = answer.next
        if (cursor) ends.push(cursor)
        if (!cursor || (joined && cursorTime(cursor) <= back)) break
      }
      const startOver = !joined && cursor !== null
      if (startOver || !before) {
        era++
        runs.clear()
        marks = ends
      }
      if (!cursor) reachedEnd = true
      else if (startOver) reachedEnd = false
      syncedAt = startedAt
      if (add(held)) changed()
    },

    /** Whether every run since `time` is here. */
    covers: (time) => reachedEnd || (marks.length > 0 && cursorTime(marks.at(-1)) <= time),

    /** Reads older runs until every one since `time` is here. */
    async extendTo(time, signal) {
      while (!this.covers(time) && marks.length && !signal?.aborted) {
        const asked = era
        const { runs: page, next } = await readPage(marks.at(-1), signal)
        if (era !== asked) continue
        const isNew = add(page)
        if (next) marks.push(next)
        else reachedEnd = true
        if (isNew || !next) changed()
      }
    },

    /** After the person paused or resumed one here. */
    setEnabled(id, enabled) {
      const automation = state.automations.get(id)
      if (!automation) return
      automation.on = enabled
      automationsText = JSON.stringify([...state.automations.values()])
      changed()
    },

    hasRunning: (kindOf, now) => state.rows.slice(-200).some(([, , time, status]) => kindOf(status, time, now) === 'running')
  }
}
