// When an automation runs, by Orca's own rules: cron in the vixie dialect or a small set of RRULEs,
// read on the automation's wall clock. Follows src/shared/automations/scheduling in Orca; the tests
// compare the two.
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const QUARTER = 15 * MINUTE
const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const DAY_NAMES = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 }
const MONTH_NAMES = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 }

function cronField(value, min, max, names = {}) {
  const result = new Set()
  const read = (part) => {
    const parsed = names[part.toUpperCase()] ?? Number(part)
    if (!part || !Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error('cron')
    return parsed
  }
  for (const part of value.split(',')) {
    const [range, stepText] = part.split('/')
    const step = stepText === undefined ? 1 : Number(stepText)
    if (!Number.isInteger(step) || step < 1) throw new Error('cron')
    let start = min
    let end = max
    if (range !== '*') {
      const [from, to] = range.split('-')
      start = read(from)
      end = to === undefined ? (stepText === undefined ? start : max) : read(to)
      // `FRI-SUN` ends on the 7 that also means Sunday.
      if (start > end && end === 0 && max === 7 && Number.isNaN(Number(to))) end = 7
    }
    if (start > end) throw new Error('cron')
    for (let n = start; n <= end; n += step) result.add(max === 7 && n === 7 ? 0 : n)
  }
  return result
}

const restricted = (field) => !field.split(',').some((term) => term.split('/')[0].trim() === '*')

function parseCron(text) {
  const parts = text.split(/\s+/)
  if (parts.length !== 5) throw new Error('cron')
  const minutes = cronField(parts[0], 0, 59)
  const hours = cronField(parts[1], 0, 23)
  const neighbors = [...hours].some((hour) => hours.has((hour + 1) % 24))
  const days = cronField(parts[2], 1, 31)
  const months = cronField(parts[3], 1, 12, MONTH_NAMES)
  const weekdays = cronField(parts[4], 0, 7, DAY_NAMES)
  const either = restricted(parts[2]) && restricted(parts[4])
  return {
    minutes,
    hours,
    // Fixed times run once on a day the clock repeats an hour; intervals run in both.
    fixed: restricted(parts[1]) && (restricted(parts[0]) || (minutes.size < 60 && !neighbors)),
    onDay: ({ month, day, weekday }) =>
      months.has(month) &&
      (either ? days.has(day) || weekdays.has(weekday) : days.has(day) && weekdays.has(weekday))
  }
}

function parseRrule(text) {
  const parts = Object.fromEntries(text.toUpperCase().split(';').map((part) => part.trim().split('=')))
  const minutes = new Set([Number(parts.BYMINUTE ?? 0)])
  if (parts.FREQ === 'HOURLY') {
    return { minutes, hours: new Set(Array.from({ length: 24 }, (_, hour) => hour)), fixed: false, onDay: () => true }
  }
  const hours = new Set([Number(parts.BYHOUR ?? 9)])
  if (parts.FREQ === 'DAILY') return { minutes, hours, fixed: true, onDay: () => true }
  if (parts.FREQ !== 'WEEKLY' || !parts.BYDAY) throw new Error('rrule')
  const weekdays = new Set(parts.BYDAY.split(',').map((code) => DAY_CODES.indexOf(code)))
  return { minutes, hours, fixed: true, onDay: ({ weekday }) => weekdays.has(weekday) }
}

const parsed = new Map()

/** The rule read once, or null for one this can't read (Orca then shows it; the calendar doesn't). */
export function readRule(text) {
  let rule = parsed.get(text)
  if (rule === undefined) {
    try {
      rule = text.includes('=') ? parseRrule(text.trim()) : parseCron(text.trim())
    } catch {
      rule = null
    }
    parsed.set(text, rule)
  }
  return rule
}

const localCalendar = {
  fields(time) {
    const date = new Date(time)
    return { month: date.getMonth() + 1, day: date.getDate(), weekday: date.getDay(), hour: date.getHours(), minute: date.getMinutes() }
  },
  startOfDay: (time) => new Date(time).setHours(0, 0, 0, 0),
  addDays(day, count) {
    const date = new Date(day)
    date.setDate(date.getDate() + count)
    return date.setHours(0, 0, 0, 0)
  },
  atTime: (day, hour, minute) => new Date(day).setHours(hour, minute, 0, 0)
}

function zonedCalendar(timeZone) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric'
  })
  // Intl is slow and offsets only change on a quarter hour, so each quarter is asked once.
  const offsets = new Map()
  const offsetAt = (time) => {
    const bucket = Math.floor(time / QUARTER)
    let offset = offsets.get(bucket)
    if (offset === undefined) {
      const p = Object.fromEntries(format.formatToParts(bucket * QUARTER).map(({ type, value }) => [type, Number(value)]))
      offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - bucket * QUARTER
      offsets.set(bucket, offset)
    }
    return offset
  }
  // A skipped time moves forward and a repeated one takes the first, as local Dates do.
  const instantOf = (wall) => {
    const before = offsetAt(wall - DAY)
    const after = offsetAt(wall + DAY)
    const earlyFits = offsetAt(wall - before) === before
    const lateFits = offsetAt(wall - after) === after
    if (earlyFits && lateFits) return Math.min(wall - before, wall - after)
    return lateFits ? wall - after : wall - before
  }
  const midnight = (time) => Math.floor((time + offsetAt(time)) / DAY) * DAY
  return {
    fields(time) {
      const wall = new Date(time + offsetAt(time))
      return { month: wall.getUTCMonth() + 1, day: wall.getUTCDate(), weekday: wall.getUTCDay(), hour: wall.getUTCHours(), minute: wall.getUTCMinutes() }
    },
    startOfDay: (time) => instantOf(midnight(time)),
    addDays: (day, count) => instantOf(midnight(day) + count * DAY),
    atTime: (day, hour, minute) => instantOf(midnight(day) + hour * HOUR + minute * MINUTE)
  }
}

const calendars = new Map()
const ownZone = Intl.DateTimeFormat().resolvedOptions().timeZone

export function calendarFor(timeZone) {
  if (!timeZone || timeZone === ownZone) return localCalendar
  let calendar = calendars.get(timeZone)
  if (!calendar) {
    try {
      calendar = zonedCalendar(timeZone)
    } catch {
      calendar = localCalendar
    }
    calendars.set(timeZone, calendar)
  }
  return calendar
}

/** Every time the rule names in [start, end), in order. */
export function occurrences(rule, calendar, start, end) {
  const times = new Set()
  const add = (time) => time >= start && time < end && times.add(time)
  // From the day before: a clock change can push a late time past midnight.
  let day = calendar.addDays(calendar.startOfDay(start), -1)
  while (day < end) {
    const next = calendar.addDays(day, 1)
    if (rule.onDay(calendar.fields(day))) {
      if (rule.fixed) {
        for (const hour of rule.hours) for (const minute of rule.minutes) add(calendar.atTime(day, hour, minute))
      } else {
        for (let time = day; time < next; time += HOUR) {
          const wall = calendar.fields(time)
          if (rule.hours.has(wall.hour)) for (const minute of rule.minutes) add(time + (minute - wall.minute) * MINUTE)
        }
      }
    }
    day = next
  }
  return [...times].sort((a, b) => a - b)
}
