// A week as the page shows it. Most runs are the same jobs going fine every day, so each day counts
// those and lists only what stands out: problems by cause, and jobs that don't run every day.
import { calendarFor, occurrences, readRule } from './schedule.js'

export const DAYS = 7
const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** Running on this many days of a week makes an automation routine; weekdays count. */
const ROUTINE_DAYS = 5
/** Orca starts a scheduled run up to this long after its time; until then it is still coming up. */
const START_WINDOW = 4 * MINUTE
/** Past this, a run Orca never recorded an end for is shown as started, not as running. */
const STILL_RUNNING = 3 * HOUR
/** From this many, one bot's jobs on a day share a card. */
const SHARED_CARD = 3

const RUNNING = new Set(['pending', 'dispatching', 'dispatched'])
const MISSED = new Set(['skipped_missed', 'skipped_unavailable', 'skipped_needs_interactive_auth'])

/** Skipped because the run before it hadn't started yet: nothing was missed. */
const WAITED = /earlier (scheduled )?run/i

/** What the calendar calls a run, or null for one with nothing to show (its check said not to run). */
export function kindOf(status, time, now, error) {
  if (status === 'completed') return 'done'
  if (status === 'dispatch_failed') return 'failed'
  if (RUNNING.has(status)) return now - time < STILL_RUNNING ? 'running' : 'started'
  return MISSED.has(status) && !WAITED.test(error ?? '') ? 'missed' : null
}

export const isProblem = (kind) => kind === 'failed' || kind === 'missed'

/** Who an automation belongs to: its bot, or for one without a bot, the agent it starts. */
export const ownerOf = (automation) => automation?.bot ?? `agent:${automation?.agent ?? ''}`

export function weekDays(start, calendar = calendarFor(null)) {
  return Array.from({ length: DAYS + 1 }, (_, i) => calendar.addDays(start, i))
}

const routine = new WeakMap()

/** Whether it runs every day, or every weekday. */
export function isRoutine(automation) {
  const rule = automation?.rule && readRule(automation.rule)
  if (!rule) return false
  let answer = routine.get(rule)
  if (answer === undefined) {
    const week = Array.from({ length: 7 }, (_, i) => ({ month: 1, day: 4 + i, weekday: (1 + i) % 7 }))
    // Every month, so a yearly reminder isn't taken for a January routine.
    const always = Array.from({ length: 12 }, (_, i) => i + 1).every(
      (month) => week.filter((day) => rule.onDay({ ...day, month })).length >= ROUTINE_DAYS
    )
    routine.set(rule, (answer = always))
  }
  return answer
}

/** Index of the first row at or after `time`; rows are in time order. */
function firstAt(rows, time) {
  let low = 0
  let high = rows.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (rows[middle][2] < time) low = middle + 1
    else high = middle
  }
  return low
}

const entryOf = (automation, id, name, kind, time, error) => ({
  id, owner: ownerOf(automation), name: automation?.name || name, kind, times: [time], error
})

/** Entries by automation and kind: another run of the same one only adds its time. */
function collection() {
  const entries = new Map()
  return {
    add(entry) {
      const key = `${entry.kind} ${entry.id}`
      const same = entries.get(key)
      if (same) same.times.push(entry.times[0])
      else entries.set(key, entry)
    },
    list: () => [...entries.values()]
  }
}

let planned = new Map()
let plannedFor = 0

/** The times a schedule names on each day of the week. Automations share schedules and the week is
 *  drawn again every minute, so each is worked out once. */
function plan(automation, days) {
  if (plannedFor !== days[0]) {
    planned = new Map()
    plannedFor = days[0]
  }
  const key = `${automation.tz} ${automation.rule}`
  let byDay = planned.get(key)
  if (!byDay) {
    byDay = Array.from({ length: DAYS }, () => [])
    let day = 0
    for (const time of occurrences(readRule(automation.rule), calendarFor(automation.tz), days[0], days[DAYS])) {
      while (time >= days[day + 1]) day++
      byDay[day].push(time)
    }
    planned.set(key, byDay)
  }
  return byDay
}

/** Cards in time order, each `{ kind, error?, entries }`; a bot with many on one day gets one card. */
function cardsOf(entries) {
  const byOwner = Map.groupBy(entries, ({ owner, kind }) => `${kind} ${owner}`)
  const cards = [...byOwner.values()].flatMap((list) => (list.length >= SHARED_CARD ? [list] : list.map((entry) => [entry])))
  return cards
    .map((list) => ({ kind: list[0].kind, entries: list }))
    .sort((a, b) => a.entries[0].times[0] - b.entries[0].times[0])
}

/**
 * `days` are the week's 7 midnights and the one after. `rows` are runs in time order:
 * [id, automation, time, status, name, error, last], and `folded` those with a `last`: one skip that
 * happened again up to then. `only` limits it to these owners when it has any.
 * Each day is { problems, cards, done, ahead, routine }; a problem's `open` counts the jobs that
 * haven't gone fine since.
 */
export function buildWeek({ days, now, automations, paused, rows, folded = [], only = new Set() }) {
  const [start, end] = [days[0], days[DAYS]]
  const week = Array.from({ length: DAYS }, () => ({ problems: new Map(), others: collection(), routine: collection(), done: 0, ahead: 0 }))
  const shown = (automation) => !only.size || only.has(ownerOf(automation))
  const dayOf = (time) => days.findIndex((_, i) => time < days[i + 1])

  const from = firstAt(rows, start)
  const to = firstAt(rows, end)
  // A deleted automation's schedule is gone; running on most of the days seen tells the same.
  const seenOn = new Map()
  let day = 0
  for (let i = from; i < to; i++) {
    while (rows[i][2] >= days[day + 1]) day++
    if (automations.has(rows[i][1])) continue
    const on = seenOn.get(rows[i][1])
    if (on) on.add(day)
    else seenOn.set(rows[i][1], new Set([day]))
  }
  // A problem is over once the same automation has gone fine since. Runs after this week count too.
  const fineAt = new Map()
  for (let i = from; i < rows.length; i++) if (rows[i][3] === 'completed') fineAt.set(rows[i][1], rows[i][2])

  const ranDaily = (id) => seenOn.get(id)?.size >= ROUTINE_DAYS

  const addProblem = (index, entry) => {
    const cause = `${entry.kind} ${entry.error ?? ''}`
    const { problems } = week[index]
    if (!problems.has(cause)) problems.set(cause, { kind: entry.kind, error: entry.error, entries: collection() })
    problems.get(cause).entries.add(entry)
  }

  const soon = Math.max(start, now - START_WINDOW)
  const begun = new Set()
  day = 0
  for (let i = from; i < to; i++) {
    const [, id, time, status, title, error] = rows[i]
    while (time >= days[day + 1]) day++
    if (time >= soon) begun.add(`${id} ${time}`)
    const automation = automations.get(id)
    const kind = kindOf(status, time, now, error)
    if (!kind || !shown(automation)) continue
    const entry = entryOf(automation, id, title, kind, time, error)
    if (isProblem(kind)) addProblem(day, entry)
    else if (isRoutine(automation) || ranDaily(id)) {
      week[day].done++
      week[day].routine.add(entry)
    } else week[day].others.add(entry)
  }

  for (const [, id, first, status, title, error, last] of folded) {
    const automation = automations.get(id)
    const kind = kindOf(status, first, now, error)
    if (last < start || first >= end || !isProblem(kind) || !shown(automation)) continue
    const again = automation?.rule && readRule(automation.rule) ? plan(automation, days).flat() : [last]
    for (const time of again) {
      if (time > first && time <= last && time >= start && time < end) addProblem(dayOf(time), entryOf(automation, id, title, kind, time, error))
    }
  }

  if (soon < end) {
    const firstDay = dayOf(soon)
    for (const automation of automations.values()) {
      if (!automation.on || paused.has(automation.bot) || !shown(automation)) continue
      if (automation.once !== null) {
        const time = automation.once
        if (time < soon || time >= end || begun.has(`${automation.id} ${time}`)) continue
        week[dayOf(time)].others.add(entryOf(automation, automation.id, automation.name, 'up', time))
        continue
      }
      if (!automation.rule || !readRule(automation.rule)) continue
      const byDay = plan(automation, days)
      const since = Math.max(soon, automation.from ?? 0)
      const list = isRoutine(automation) ? 'routine' : 'others'
      for (let index = firstDay; index < DAYS; index++) {
        let times = byDay[index]
        // Only the day `since` falls on needs a closer look.
        if (times.length && times[0] < since) times = times.filter((time) => time >= since)
        if (index === firstDay && begun.size) times = times.filter((time) => !begun.has(`${automation.id} ${time}`))
        if (!times.length) continue
        if (list === 'routine') week[index].ahead += times.length
        week[index][list].add({ ...entryOf(automation, automation.id, automation.name, 'up', times[0]), times })
      }
    }
  }

  return week.map(({ problems, others, routine, ...counts }) => ({
    ...counts,
    routine: routine.list(),
    problems: [...problems.values()]
      .map(({ entries, ...problem }) => {
        const list = entries.list().map((entry) => ({ ...entry, isOver: fineAt.get(entry.id) > entry.times.at(-1) }))
        // What still needs someone comes first, in the card and among the cards.
        list.sort((a, b) => a.isOver - b.isOver)
        return { ...problem, entries: list, open: list.filter(({ isOver }) => !isOver).length }
      })
      .sort((a, b) => b.open - a.open || b.entries.length - a.entries.length),
    cards: cardsOf(others.list())
  }))
}
