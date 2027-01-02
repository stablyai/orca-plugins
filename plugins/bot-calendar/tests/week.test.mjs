import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarFor } from '../panel/schedule.js'
import { buildWeek, isRoutine, kindOf, weekDays } from '../panel/week.js'

const HOUR = 3_600_000
const local = calendarFor(null)
// A Tuesday.
const today = new Date(2027, 0, 5).getTime()
const now = today + 14 * HOUR
const days = weekDays(today)
const automation = (id, more) => [id, { id, name: id, bot: 'b', agent: 'claude', on: true, rule: null, tz: null, from: 0, once: null, ...more }]
const week = (automations, rows = [], more) =>
  buildWeek({ days, now, automations: new Map(automations), paused: new Set(), rows, ...more })
const names = (cards) => cards.map(({ entries }) => entries.map(({ id }) => id))

test('work that runs every day is counted, not listed', () => {
  const [first, second] = week([automation('a', { rule: '0 9,16 * * *' })], [['r', 'a', today + 9 * HOUR, 'completed', 'a']])
  assert.deepEqual([first.done, first.ahead, first.cards, first.problems], [1, 1, [], []])
  assert.deepEqual([second.done, second.ahead], [0, 2])
  assert.deepEqual(second.routine[0].times.length, 2)
})

test('routine means most days of every week', () => {
  const rules = { '0 9 * * *': true, '0 9 * * 1-5': true, 'FREQ=HOURLY;BYMINUTE=0': true, '0 9 * * 1,4': false, '0 9 13 11 *': false, '0 9 * 1 *': false }
  for (const [rule, expected] of Object.entries(rules)) assert.equal(isRoutine({ rule }), expected, rule)
  assert.equal(isRoutine({ rule: null }), false)
})

test('a job that does not run every day gets a card', () => {
  const built = week([automation('weekly', { rule: '0 10 * * 4' }), automation('once', { once: local.atTime(days[1], 10, 5) })])
  assert.deepEqual(built.map(({ cards }) => names(cards)), [[], [['once']], [['weekly']], [], [], [], []])
})

test('failures with one cause share a card, the largest first, routine or not', () => {
  const rows = [
    ['r1', 'a', today + 1, 'dispatch_failed', 'a', 'Broke'],
    ['r2', 'b', today + 2, 'dispatch_failed', 'b', 'Usage limit'],
    ['r3', 'c', today + 3, 'dispatch_failed', 'c', 'Usage limit'],
    ['r4', 'c', today + 4, 'dispatch_failed', 'c', 'Usage limit']
  ]
  const [{ problems }] = week([automation('a'), automation('b'), automation('c', { rule: '0 * * * *' })], rows)
  assert.deepEqual(problems.map(({ error, entries }) => [error, entries.map(({ id, times }) => [id, times.length])]), [
    ['Usage limit', [['b', 1], ['c', 2]]],
    ['Broke', [['a', 1]]]
  ])
})

test('one bot’s many jobs on a day share a card', () => {
  const at = (hour) => ({ once: local.atTime(days[1], hour, 0) })
  const built = week([automation('a', at(9)), automation('b', at(10)), automation('c', at(11)), automation('d', { ...at(8), bot: 'other' })])
  assert.deepEqual(names(built[1].cards), [['d'], ['a', 'b', 'c']])
})

test('a time that passed without a run is not made up', () => {
  assert.equal(week([automation('a', { rule: '0 9 * * *' })])[0].done, 0)
})

test('a run that is starting shows once', () => {
  const due = now - 60_000
  const rule = `${new Date(due).getMinutes()} ${new Date(due).getHours()} * * 2`
  const kinds = ([{ cards }]) => cards.map(({ kind }) => kind)
  assert.deepEqual(kinds(week([automation('a', { rule })])), ['up'])
  assert.deepEqual(kinds(week([automation('a', { rule })], [['r', 'a', due, 'dispatched', 'a']])), ['running'])
})

test('a deleted daily automation stays routine, and a deleted one-off keeps its name', () => {
  const past = weekDays(local.addDays(today, -7))
  const rows = [...past.slice(0, 6).map((day, i) => [`r${i}`, 'daily', day, 'completed', 'Old sweep']), ['x', 'gone', past[6], 'completed', 'Old digest']]
  const built = buildWeek({ days: past, now, automations: new Map(), paused: new Set(), rows })
  assert.deepEqual(built.map(({ done }) => done), [1, 1, 1, 1, 1, 1, 0])
  assert.equal(built[6].cards[0].entries[0].name, 'Old digest')
})

test('nothing is coming up for a paused bot or a paused automation', () => {
  const rule = '0 16 * * *'
  assert.equal(week([automation('a', { rule })], [], { paused: new Set(['b']) })[0].ahead, 0)
  assert.equal(week([automation('a', { rule, on: false })])[0].ahead, 0)
})

test('picking bots leaves out everyone else’s work and counts', () => {
  const list = [automation('a', { rule: '0 16 * * *' }), automation('b', { rule: '0 17 * * *', bot: 'other' })]
  const rows = [['r', 'b', today, 'dispatch_failed', 'b', 'Broke']]
  const [first] = week(list, rows, { only: new Set(['b']) })
  assert.deepEqual([first.ahead, first.problems], [1, []])
})

test('run statuses', () => {
  const kinds = ['completed', 'dispatch_failed', 'skipped_missed', 'skipped_precheck', 'dispatched', 'something_new']
  assert.deepEqual(kinds.map((status) => kindOf(status, now, now)), ['done', 'failed', 'missed', null, 'running', null])
  assert.equal(kindOf('dispatched', now - 4 * HOUR, now), 'started')
  assert.equal(kindOf('skipped_unavailable', now, now, 'An earlier scheduled run was still waiting to start, so Orca skipped this one.'), null)
})

test('a skip that happened again shows on each of its days', () => {
  const row = ['r', 'a', days[0] + 9 * HOUR, 'skipped_missed', 'a', 'No host', days[2] + 9 * HOUR]
  const later = days[3] + 12 * HOUR
  const built = week([automation('a', { rule: '0 9 * * *' })], [row], { now: later, folded: [row] })
  assert.deepEqual(built.map(({ problems }) => problems.length), [1, 1, 1, 0, 0, 0, 0])
  const before = buildWeek({ days: weekDays(days[1]), now: later, automations: new Map([automation('a', { rule: '0 9 * * *' })]), paused: new Set(), rows: [row], folded: [row] })
  assert.deepEqual(before.map(({ problems }) => problems.length), [1, 1, 0, 0, 0, 0, 0])
})

test('a problem is over once the same automation has gone fine since, this week or later', () => {
  const rows = [
    ['r0', 'a', today, 'completed', 'a'],
    ['r1', 'a', today + 1, 'dispatch_failed', 'a', 'Limit'],
    ['r2', 'b', today + 2, 'dispatch_failed', 'b', 'Limit'],
    ['r3', 'c', today + 3, 'dispatch_failed', 'c', 'Broke'],
    ['r4', 'c', today + 5 * HOUR, 'completed', 'c'],
    ['r5', 'b', days[7] + HOUR, 'completed', 'b']
  ]
  const list = [automation('a'), automation('b'), automation('c')]
  const [{ problems }] = week(list, rows.slice(0, 5))
  assert.deepEqual(problems.map(({ error, open, entries }) => [error, open, entries.map(({ id, isOver }) => [id, isOver])]), [
    ['Limit', 2, [['a', false], ['b', false]]],
    ['Broke', 0, [['c', true]]]
  ])
  assert.equal(week(list, rows)[0].problems[0].open, 1)
})
