// The page. Its seven days are made once; after that only a day whose contents changed is written,
// so a refresh, a new week or the clock never rebuilds the calendar.
import { createPictures } from './pictures.js'
import { calendarFor } from './schedule.js'
import { createStore } from './store.js'
import { buildWeek, DAYS, isProblem, kindOf, ownerOf, weekDays } from './week.js'

const REFRESH_MS = 60_000
const LISTS_MS = 5 * REFRESH_MS
/** Yesterday and the day before come first: what went wrong matters as much as what is next. */
const DAYS_BACK = 2
/** A card with several bots shows this many faces. */
const FACES = 6
/** Orca asks the person before this plugin changes an automation, so the answer can take a while. */
const ASK_MS = 120_000

const orca = window.orca
const $ = (id) => document.getElementById(id)
const calendar = $('calendar')
const details = $('details')
const local = calendarFor(null)

const storage = (() => {
  try {
    return window.localStorage
  } catch {
    return { getItem: () => null, setItem: () => {} }
  }
})()

const request = (name, input, options) => orca.plugin.request(name, input, options)

// ---- Text

const locale = orca?.locale || undefined
const format = (options) => {
  const formatter = new Intl.DateTimeFormat(locale, options)
  return (time) => formatter.format(time)
}
const clock = format({ hour: 'numeric', minute: '2-digit' })
const weekday = format({ weekday: 'short' })
const fullDay = format({ weekday: 'long', month: 'long', day: 'numeric' })
const months = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escape = (text) => text.replace(/[&<>"]/g, (char) => ESCAPES[char])
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "CoS sweep (every 15 min)" reads as "CoS sweep" on a card; its details keep the full name. */
const shortName = (name) => name.replace(/\s*\((?!#)[^)]*\)\s*/g, ' ').trim() || name

const KINDS = { done: 'Done', failed: 'Failed', missed: 'Missed', running: 'Running now', started: 'Started', up: '' }
/** Orca's most common failure, said the way a person would; the details keep Orca's words. */
const causeOf = ({ kind, error }) =>
  /usage limit/i.test(error ?? '') ? 'Hit a usage limit' : error || (kind === 'missed' ? 'Missed' : 'Failed')

const list = new Intl.ListFormat(locale, { type: 'conjunction' })

/** When a job runs on a day, as a person would say it: "Every hour", "9:00 AM and 5:00 PM". */
function whenText(times) {
  if (times.length <= 3) return list.format(times.map(clock))
  const minutes = Math.round((times[1] - times[0]) / 60_000)
  const isEven = times.every((time, i) => !i || Math.round((time - times[i - 1]) / 60_000) === minutes)
  if (!isEven) return `${times.length} times, ${clock(times[0])} to ${clock(times.at(-1))}`
  if (minutes < 60) return `Every ${minutes} minutes`
  return minutes === 60 ? 'Every hour' : minutes % 60 ? `${times.length} times a day` : `Every ${minutes / 60} hours`
}

function dayName(time) {
  const today = local.startOfDay(Date.now())
  const near = { [local.addDays(today, -1)]: 'Yesterday', [today]: 'Today', [local.addDays(today, 1)]: 'Tomorrow' }
  return near[local.startOfDay(time)] ?? fullDay(time)
}

/** The day inside a sentence: "jobs tomorrow", "jobs on Monday, January 4". */
function onDay(time) {
  const name = dayName(time)
  return name === fullDay(time) ? `on ${name}` : name.toLowerCase()
}

// ---- State

const sheet = new CSSStyleSheet()
document.adoptedStyleSheets = [sheet]

const store = createStore({
  request,
  storage,
  onChange: () => draw(),
  later: (save) => (window.requestIdleCallback ? requestIdleCallback(save, { timeout: 2000 }) : setTimeout(save, 500))
})
const pictures = createPictures({ request, storage, sheet, onNew: () => draw() })

const homeStart = () => local.addDays(local.startOfDay(Date.now()), -DAYS_BACK)
let start = homeStart()
/** Around today: the week moves on by itself at midnight. */
let following = true
let week = []
let days = []
let owners = new Map()
/** What the person chose at the top, kept for next time. */
const choice = (name, fallback) => {
  const key = `bot-calendar:${name}:1`
  let saved = null
  try {
    saved = JSON.parse(storage.getItem(key))
  } catch {
    // The fallback, then.
  }
  return {
    value: saved ?? fallback,
    keep(value) {
      try {
        storage.setItem(key, JSON.stringify(value))
      } catch {
        // Kept for this visit only.
      }
    }
  }
}
const savedOnly = choice('only', [])
const only = new Set(savedOnly.value)
const savedRoutine = choice('routine', false)
/** Whether each day lists its routine jobs, or only counts them. */
let listsRoutine = savedRoutine.value === true

const nameOf = (owner) => owners.get(owner)?.name ?? 'Deleted automation'

// ---- Drawing

function face(owner) {
  const bot = owners.get(owner)
  const letter = !bot || pictures.has(bot) ? '' : escape(bot.picture?.emoji ?? [...bot.name][0]?.toUpperCase() ?? '')
  return `<i class="face ${pictures.classOf(owner)}" aria-hidden="true">${letter}</i>`
}

function problemHtml(problem, at) {
  const bots = [...new Set(problem.entries.map(({ owner }) => owner))]
  const [first] = problem.entries
  const who = bots.length > 1 ? `${bots.length} bots, ${count(problem.entries.length, 'job')}` : problem.entries.length > 1 ? `${nameOf(bots[0])}, ${problem.entries.length} jobs` : shortName(first.name)
  const { open } = problem
  const now = open < problem.entries.length ? `${open} ${open === 1 ? "hasn't" : "haven't"} worked since` : ''
  return (
    `<button class="card ${problem.kind}" data-at="${at}"><b>${escape(causeOf(problem))}</b><small>${escape(who)}</small>` +
    `${now && `<small class="since">${now}</small>`}` +
    `<span class="faces">${bots.slice(0, FACES).map(face).join('')}${bots.length > FACES ? `<em>+${bots.length - FACES}</em>` : ''}</span></button>`
  )
}

function cardHtml({ kind, entries }, at) {
  const [first] = entries
  const isShared = entries.length > 1
  const title = isShared ? count(entries.length, 'job') : shortName(first.name)
  const note = isShared ? nameOf(first.owner) : kind === 'running' ? KINDS.running : clock(first.times[0])
  return (
    `<button class="card one ${kind} ${pictures.classOf(first.owner)}" data-at="${at}" aria-label="${escape([title, nameOf(first.owner), note].join(', '))}">` +
    `${face(first.owner)}<span><b>${escape(title)}</b><small>${escape(note)}</small></span></button>`
  )
}

/** A day's routine jobs, each once however often it runs. */
function routineJobs(index) {
  const jobs = new Map()
  for (const { kind, ...entry } of week[index].routine) {
    const job = jobs.get(entry.id) ?? { ...entry, kind: '', times: [] }
    job.times = [...job.times, ...entry.times].sort((a, b) => a - b)
    jobs.set(entry.id, job)
  }
  return [...jobs.values()].sort((a, b) => nameOf(a.owner).localeCompare(nameOf(b.owner)) || a.times[0] - b.times[0])
}

function jobHtml(job, at) {
  return (
    `<button class="job" data-at="${at}">${face(job.owner)}<span><b>${escape(shortName(job.name))}</b>` +
    `<small>${escape(whenText(job.times))}</small></span></button>`
  )
}

/** The jobs of problems that are wholly over, each with what had gone wrong. */
const overJobs = (index) =>
  week[index].problems.filter(({ open }) => !open).flatMap((problem) => problem.entries.map((entry) => ({ ...entry, cause: causeOf(problem) })))

function dayHtml(day, index) {
  const { problems, cards, routine } = week[index]
  const body =
    problems.map((problem, i) => (problem.open ? problemHtml(problem, `${index}:problems:${i}`) : '')).join('') +
    cards.map((card, i) => cardHtml(card, `${index}:cards:${i}`)).join('')
  const jobs = new Set(routine.map(({ id }) => id)).size
  const isOver = days[index + 1] <= Date.now()
  const rest = jobs ? `<button class="routine" data-at="${index}:routine">${count(jobs, 'routine job')}${isOver ? ' ran' : ''}</button>` : ''
  const fixed = overJobs(index).length
  const over = fixed ? `<button class="routine" data-at="${index}:over">${count(fixed, 'job')} failed, working again</button>` : ''
  const listed = listsRoutine ? routineJobs(index).map((job, i) => jobHtml(job, `${index}:job:${i}`)).join('') : ''
  return `<h2>${weekday(day)} <b>${new Date(day).getDate()}</b></h2>${body}${over}${rest}${listed}`
}

calendar.innerHTML = '<section></section>'.repeat(DAYS)
const columns = [...calendar.children]
const written = new Map()
/** Writes only what differs from what is there. */
function write(el, html) {
  if (written.get(el) === html) return
  written.set(el, html)
  el.innerHTML = html
}

function drawFaces() {
  const html = [...owners.values()]
    .filter((bot) => bot.active)
    .map((bot) => `<button data-owner="${escape(bot.id)}" aria-pressed="${only.has(bot.id)}" aria-label="${escape(bot.name)}">${face(bot.id)}</button>`)
    .join('')
  write($('faces'), html)
  $('faces').classList.toggle('some', only.size > 0)
}

function readOwners() {
  const { automations, bots } = store.state
  owners = new Map(bots.map((bot) => [bot.id, { ...bot, active: false }]))
  for (const automation of automations.values()) {
    const id = ownerOf(automation)
    if (!owners.has(id)) {
      const agent = automation.agent || 'agent'
      owners.set(id, { id, name: automation.bot ? 'Bot' : agent[0].toUpperCase() + agent.slice(1), picture: null, active: false })
    }
    if (automation.on) owners.get(id).active = true
  }
  if (!owners.has(ownerOf(null))) owners.set(ownerOf(null), { id: ownerOf(null), name: 'Deleted automation', picture: null })
  // Not before the lists are in, or a saved pick would be dropped.
  if (bots.length) for (const id of only) if (!owners.get(id)?.active) only.delete(id)
}

function paint() {
  const now = Date.now()
  if (following) start = homeStart()
  days = weekDays(start)
  readOwners()
  const paused = new Set(store.state.bots.filter((bot) => bot.paused).map((bot) => bot.id))
  week = buildWeek({ days, now, automations: store.state.automations, paused, rows: store.state.rows, folded: store.state.folded, only })
  pictures.apply([...owners.values()])
  const today = local.startOfDay(now)
  $('title').textContent = months.formatRange(days[0], days[DAYS - 1])
  $('today').disabled = following
  $('routine').setAttribute('aria-checked', listsRoutine)
  columns.forEach((el, i) => {
    el.className = days[i] === today ? 'today' : days[i] < today ? 'past' : ''
    write(el, dayHtml(days[i], i))
  })
  drawFaces()
  const isEmpty = store.state.ready && !store.state.automations.size && !store.state.rows.length
  $('empty').hidden = !isEmpty
}

let queued = false
/** Draws once per frame, however many answers arrive in it. */
function draw() {
  if (queued) return
  queued = true
  requestAnimationFrame(() => {
    queued = false
    paint()
  })
}

// ---- Details

/** Paused from these details, so they can offer to resume it. */
const pausedHere = new Set()
let openDetails = null

const actionsFor = (id) => {
  const automation = store.state.automations.get(id)
  if (!automation || (!automation.on && !pausedHere.has(id))) return ''
  return `<button class="act" data-set="${escape(id)}">${automation.on ? 'Pause' : 'Resume'}</button>`
}

function entryHtml({ id, owner, name, kind, times, isOver, cause }, faced) {
  const state = pausedHere.has(id) ? 'Paused' : isProblem(kind) ? '' : (KINDS[kind] ?? '')
  const line = [state, whenText(times), faced && nameOf(owner)].filter(Boolean).map(escape).join(' · ')
  const since = cause ? escape(cause) : isProblem(kind) ? (isOver ? 'Working again' : `<span class="${kind}">Hasn't worked since</span>`) : ''
  return `<li>${faced ? face(owner) : ''}<div><b>${escape(name)}</b><p>${line}</p>${since && `<p>${since}</p>`}</div>${actionsFor(id)}</li>`
}

function fillDetails() {
  const { day, problem, about, entries } = openDetails
  const faced = new Set(entries.map(({ owner }) => owner)).size > 1
  const [{ owner }] = entries
  const what = problem ? causeOf(problem) : about ? about : entries.length > 1 ? 'Jobs' : ''
  // One bot's details are about that bot; several bots' are about what they have in common.
  const title = faced ? what : nameOf(owner)
  const under = faced || problem || !what ? dayName(day) : `${what} ${onDay(day)}`
  // The title already says what several bots have in common.
  const cause = problem?.error && !faced ? `<p class="cause ${problem.kind}">${escape(problem.error)}</p>` : ''
  details.innerHTML =
    `<header>${faced ? '' : face(owner)}<div><h2>${escape(title)}</h2><p>${escape(under)}</p></div>` +
    `${!faced && store.state.bots.some(({ id }) => id === owner) ? `<button class="act" data-bot="${escape(owner)}">Open bot</button>` : ''}</header>` +
    `${cause}<ul>${entries.map((entry) => entryHtml(entry, faced)).join('')}</ul>`
}

function showDetails(anchor, content) {
  openDetails = content
  pausedHere.clear()
  fillDetails()
  details.showPopover()
  details.scrollTop = 0
  const at = anchor.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = details
  const below = at.bottom + 6 + height <= innerHeight - 8
  const top = below ? at.bottom + 6 : Math.max(8, at.top - 6 - height)
  details.style.left = `${Math.max(8, Math.min(at.left, innerWidth - width - 8))}px`
  details.style.top = `${Math.max(8, Math.min(top, innerHeight - height - 8))}px`
}

calendar.addEventListener('click', ({ target }) => {
  const button = target.closest('[data-at]')
  if (!button) return
  const [index, group, i] = button.dataset.at.split(':')
  const day = days[index]
  if (group === 'routine') return showDetails(button, { day, about: 'Routine jobs', entries: routineJobs(index) })
  if (group === 'job') return showDetails(button, { day, entries: [routineJobs(index)[i]] })
  if (group === 'over') return showDetails(button, { day, about: 'Failed, working again', entries: overJobs(index) })
  const { entries, ...card } = week[index][group][i]
  showDetails(button, { day, entries, problem: group === 'problems' ? card : null })
})

details.addEventListener('click', ({ target }) => {
  const button = target.closest('[data-bot]')
  if (!button) return
  request('openBot', { bot: button.dataset.bot }).then(
    () => details.hidePopover(),
    () => (button.textContent = "Couldn't open")
  )
})

details.addEventListener('click', async ({ target }) => {
  const button = target.closest('[data-set]')
  if (!button) return
  const id = button.dataset.set
  const enabled = !store.state.automations.get(id).on
  const shown = openDetails
  button.disabled = true
  let failure = ''
  try {
    const { updated, reason } = await request('setEnabled', { id, enabled }, { timeoutMs: ASK_MS })
    if (updated) {
      if (enabled) pausedHere.delete(id)
      else pausedHere.add(id)
      store.setEnabled(id, enabled)
    } else if (reason !== 'cancelled') failure = reason === 'changed' ? 'It changed meanwhile. Try again.' : "Orca couldn't ask you to confirm this."
  } catch (error) {
    failure = error?.code === 'not_permitted' ? 'This one can only be changed in Orca.' : `Couldn't ${enabled ? 'resume' : 'pause'} it. Try again.`
  }
  if (openDetails !== shown || !details.matches(':popover-open')) return
  fillDetails()
  // Writing the details again dropped the button that had the keyboard.
  details.querySelector(`[data-set="${CSS.escape(id)}"]`)?.focus()
  if (failure) {
    const note = Object.assign(document.createElement('p'), { className: 'failed', textContent: failure })
    details.append(note)
  }
})

// ---- Weeks and bots

const status = $('status')
/** What each job has to say; a job clears only its own. */
const notes = { refresh: null, week: null }
let reading = null

function say(job, text, retry) {
  notes[job] = text ? { text, retry } : null
  const note = notes.refresh ?? notes.week
  status.textContent = note?.text ?? ''
  if (!note?.retry) return
  const button = Object.assign(document.createElement('button'), { textContent: 'Try again' })
  button.onclick = note.retry
  status.append(' ', button)
}

/** Reads the runs of a past week that aren't here yet, drawing them as they come. */
async function readWeek() {
  reading?.abort()
  reading = null
  say('week')
  if (!store.state.ready || store.covers(days[0]) || days[0] > Date.now()) return
  const mine = (reading = new AbortController())
  const slow = setTimeout(() => say('week', 'Loading earlier runs…'), 300)
  try {
    await store.extendTo(days[0], mine.signal)
    if (reading === mine) say('week')
  } catch {
    if (reading === mine) say('week', "Couldn't load earlier runs.", readWeek)
  } finally {
    clearTimeout(slow)
    if (reading === mine) reading = null
  }
}

function goTo(time) {
  following = time === homeStart()
  start = time
  paint()
  calendar.scrollTop = 0
  readWeek()
}

$('previous').onclick = () => goTo(local.addDays(start, -DAYS))
$('next').onclick = () => goTo(local.addDays(start, DAYS))
$('today').onclick = () => goTo(homeStart())
$('routine').onclick = () => {
  listsRoutine = !listsRoutine
  savedRoutine.keep(listsRoutine)
  paint()
}
$('faces').addEventListener('click', ({ target }) => {
  const owner = target.closest('button')?.dataset.owner
  if (!owner) return
  if (!only.delete(owner)) only.add(owner)
  savedOnly.keep([...only])
  paint()
  $('faces').querySelector(`[data-owner="${CSS.escape(owner)}"]`)?.focus()
})

// ---- Keeping up to date

let mark = ''
let listsAt = 0
let refreshing = false

async function refresh(all = false) {
  if (refreshing) return
  refreshing = true
  const lists = all || Date.now() - listsAt > LISTS_MS
  try {
    const pulse = await request('pulse', {})
    const moved = pulse.mark !== mark
    const jobs = []
    if (lists || moved) jobs.push(store.syncAutomations())
    if (lists) jobs.push(store.syncBots().then(() => void pictures.load(store.state.bots)))
    // A list cut short can't tell whether the rest changed.
    if (all || moved || pulse.truncated || store.hasRunning(kindOf, Date.now())) jobs.push(store.syncRuns({ deep: lists }))
    await Promise.all(jobs)
    // Only now: after a failure the same change is still to be read.
    mark = pulse.mark
    if (lists) listsAt = Date.now()
    say('refresh')
    if (!reading) readWeek()
  } catch {
    say('refresh', store.state.ready ? "Couldn't refresh." : "Couldn't read your automations.", () => refresh(true))
  } finally {
    refreshing = false
  }
}

/** On the minute: the line moves, and a run whose time came turns from coming up to started. */
function tick() {
  setTimeout(tick, REFRESH_MS - (Date.now() % REFRESH_MS) + 50)
  if (document.visibilityState === 'visible') {
    draw()
    refresh()
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    draw()
    refresh()
  }
})

store.restore()
paint()
setTimeout(tick, REFRESH_MS - (Date.now() % REFRESH_MS) + 50)
refresh(true)
