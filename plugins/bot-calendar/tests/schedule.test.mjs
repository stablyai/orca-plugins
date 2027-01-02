import assert from 'node:assert/strict'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { createRequire } from 'node:module'
import { calendarFor, occurrences, readRule } from '../panel/schedule.js'

const LA = 'America/Los_Angeles'
const at = (text) => Date.parse(text)
const iso = (times) => times.map((time) => new Date(time).toISOString().slice(0, 16))
const between = (rule, zone, start, end) => iso(occurrences(readRule(rule), calendarFor(zone), at(start), at(end)))

test('reads cron and RRULE times on the automation’s own clock', () => {
  assert.deepEqual(between('0 9 * * 1-5', LA, '2027-01-08T00:00Z', '2027-01-12T00:00Z'), ['2027-01-08T17:00', '2027-01-11T17:00'])
  assert.deepEqual(between('FREQ=WEEKLY;BYDAY=MO;BYHOUR=9;BYMINUTE=30', 'Asia/Tokyo', '2027-01-08T00:00Z', '2027-01-12T00:00Z'), ['2027-01-11T00:30'])
  assert.deepEqual(between('FREQ=DAILY;BYHOUR=7;BYMINUTE=15', 'UTC', '2027-01-08T00:00Z', '2027-01-10T00:00Z'), ['2027-01-08T07:15', '2027-01-09T07:15'])
})

test('either day field is enough when both are restricted', () => {
  assert.deepEqual(between('0 0 13 * FRI', 'UTC', '2027-01-08T00:00Z', '2027-01-16T00:00Z'), ['2027-01-08T00:00', '2027-01-13T00:00', '2027-01-15T00:00'])
})

test('a yearly cron stays out of other months', () => {
  assert.deepEqual(between('0 9 13 11 *', 'UTC', '2027-01-01T00:00Z', '2027-02-01T00:00Z'), [])
})

test('a fixed time runs once when the clock repeats an hour, an interval in both', () => {
  const day = ['2026-11-01T07:00Z', '2026-11-02T08:00Z']
  assert.deepEqual(between('30 1 * * *', LA, ...day), ['2026-11-01T08:30'])
  assert.equal(between('0 * * * *', LA, ...day).length, 25)
})

test('a time the clock skips runs the gap later', () => {
  assert.deepEqual(between('30 2 * * *', LA, '2027-03-14T08:00Z', '2027-03-15T07:00Z'), ['2027-03-14T10:30'])
})

test('a rule it cannot read is left out', () => {
  for (const rule of ['', 'soon', '61 * * * *', '* * * *', 'FREQ=MONTHLY;BYHOUR=9']) assert.equal(readRule(rule), null)
})

// With ORCA_DIR set, every rule is compared with what Orca itself would do.
const scheduling = process.env.ORCA_DIR && path.join(process.env.ORCA_DIR, 'src/shared/automations/scheduling/automation-schedule-occurrences.ts')
test('agrees with Orca', { skip: scheduling ? false : 'set ORCA_DIR' }, async () => {
  const { build } = createRequire(path.join(process.env.ORCA_DIR, 'package.json'))('esbuild')
  const { outputFiles } = await build({ entryPoints: [scheduling], bundle: true, write: false, format: 'esm', platform: 'node' })
  const { nextAutomationOccurrenceAfter } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
  const rules = [
    '*/15 * * * *', '11 * * * *', '43 */2 * * *', '0 */4 * * *', '0 9,17 * * *', '0,30 7,13,17,21 * * *', '*/20 9-11 * * *',
    '0 10 * * 1,4', '30 9 11,25 * *', '0 0 1-7 * MON', '5 4 * * SUN', '0 12 * JAN,MAR FRI-SUN', '30 1 * * *', '30 2 * * *', '*/30 2 * * *',
    'FREQ=HOURLY;BYMINUTE=5', 'FREQ=DAILY;BYHOUR=23;BYMINUTE=59', 'FREQ=WEEKLY;BYDAY=MO,WE,SU;BYHOUR=2;BYMINUTE=30'
  ]
  // A plain week, and the weeks the clocks change in the two zones that do.
  const weeks = ['2027-01-04', '2026-10-30', '2027-03-12', '2027-03-26'].map((day) => at(`${day}T08:00Z`))
  for (const zone of [LA, 'Europe/Berlin', 'Asia/Kolkata', 'UTC']) {
    for (const rule of rules) {
      for (const start of weeks) {
        const end = start + 7 * 86_400_000
        const expected = []
        for (let time = start - 1; (time = nextAutomationOccurrenceAfter(rule, 0, time, zone)) < end; ) expected.push(time)
        assert.deepEqual(iso(occurrences(readRule(rule), calendarFor(zone), start, end)), iso(expected), `${rule} in ${zone} from ${new Date(start).toISOString()}`)
      }
    }
  }
})
