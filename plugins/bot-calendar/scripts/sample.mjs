// A made-up Orca for the preview, the tests and the listing images, in the shape the `orca`
// command answers with.
const MINUTE = 60_000
const DAY = 86_400_000

const BOTS = [
  ['scout', 'Scout', 'D1'],
  ['marlin', 'Marlin', 'O1'],
  ['ledger', 'Ledger', 'J1'],
  ['echo', 'Echo', 'R3'],
  ['tide', 'Tide', 'A1'],
  ['harbor', 'Harbor', 'P3'],
  ['coral', 'Coral', 'M1'],
  ['kelp', 'Kelp', 'T1']
]

// Bot, name, schedule, and what went wrong with its runs that many days ago.
const AUTOMATIONS = [
  ['scout', 'Morning bug digest', '0 9 * * 1-5'],
  ['scout', 'Triage new bugs', '*/30 * * * *'],
  ['scout', 'Duplicate issue sweep', '30 14 * * *'],
  ['marlin', 'Docs link check', '0 6 * * *', { 1: 'limit' }],
  ['marlin', 'Update changelog', '0 11 * * 2,4'],
  ['marlin', 'Refresh API examples', '0 15 * * 1'],
  ['ledger', 'Dependency check', '0 4 * * *', { 2: 'registry' }],
  ['ledger', 'Weekly cost report', '0 16 * * 5'],
  ['ledger', 'License audit', '0 10 * * 3'],
  ['echo', 'Customer digest', '0 9 * * *', { 1: 'limit' }],
  ['echo', 'Inbox sweep', '0 * * * *'],
  ['echo', 'Follow up on open questions', '0 13 * * *', { 2: 'asleep' }],
  ['tide', 'Disk space check', '0 8,18 * * *'],
  ['tide', 'Certificate check', '0 10 * * 1'],
  ['tide', 'Preview cleanup', '15 */2 * * *'],
  ['harbor', 'Nightly smoke test', '0 2 * * *'],
  ['harbor', 'Release readiness', '30 11 * * 1-5', { 1: 'limit' }],
  ['coral', 'Partner news roundup', '0 15 * * 2', { 1: 'limit' }],
  ['harbor', 'Tag the weekly release', '0 17 * * 4'],
  ['coral', 'Social mentions report', '0 9 * * *'],
  ['coral', 'Draft the newsletter', '0 10 * * 2'],
  ['coral', 'Community questions', '0 12,17 * * *'],
  ['kelp', 'Accessibility scan', '0 9 * * 1,4'],
  ['kelp', 'Screenshot review', '0 9 * * *', { 1: 'limit' }],
  ['kelp', 'Design token drift', '0 14 * * 3']
]

const PROBLEMS = {
  limit: ['dispatch_failed', 'The agent hit its usage limit.'],
  registry: ['dispatch_failed', 'The package registry refused the sign-in.'],
  asleep: ['skipped_missed', 'Orca was not running when this was due.']
}

const idOf = (name) => `sample-${name.toLowerCase().replaceAll(' ', '-')}`

/** `occurrences`, `readRule` and `calendarFor` come from the page, which has the schedule rules. */
export function sampleOrca({ now, readRule, calendarFor, occurrences, pastDays = 21 }) {
  const calendar = calendarFor(null)
  const bots = BOTS.map(([id, name]) => ({ id, name, agent: 'claude', paused: false }))
  const pictures = new Map(BOTS.map(([id, , mascot]) => [id, { mascot, color: null }]))
  const runs = []
  const automations = AUTOMATIONS.map(([bot, name, rrule, went = {}], i) => {
    const id = idOf(name)
    const today = calendar.startOfDay(now)
    for (const time of occurrences(readRule(rrule), calendar, calendar.addDays(today, -pastDays), now)) {
      const [status, error] = PROBLEMS[went[Math.round((today - calendar.startOfDay(time)) / DAY)]] ?? ['completed', null]
      const startedAt = time + ((i * 37) % 170) * 1000
      const isLast = name === 'Triage new bugs' && now - time < 30 * MINUTE
      runs.push({
        id: `${id}-${time}`, automationId: id, title: name, trigger: 'scheduled', scheduledFor: time,
        startedAt, createdAt: startedAt, status: isLast ? 'dispatched' : status, error
      })
    }
    return {
      id, name, rrule, prompt: 'Sample', agentId: 'claude', enabled: true, timezone: null,
      dtstart: now - 90 * DAY, bot: { botId: bot, runsIn: 'new' }
    }
  })
  const once = (bot, name, by, on) => automations.push({
    id: idOf(name), name, rrule: null, prompt: 'Sample', agentId: 'claude', enabled: true,
    timezone: null, dtstart: null, once: { by }, on, bot: { botId: bot, runsIn: 'chat' }
  })
  const today = calendar.startOfDay(now)
  once('scout', 'Check the login fix held', calendar.atTime(today, 16, 0))
  once('kelp', 'Compare the new icons', calendar.atTime(calendar.addDays(today, 1), 11, 0))
  once('tide', 'Retry the backup restore', calendar.atTime(calendar.addDays(today, 3), 9, 30))
  once('echo', 'Ask about the beta feedback', calendar.atTime(calendar.addDays(today, 4), 14, 0))
  once('harbor', 'See if PR 482 merged', calendar.atTime(calendar.addDays(today, 2), 15, 5))
  once('marlin', 'Follow up on the API draft', calendar.atTime(calendar.addDays(today, 3), 10, 0))
  once('harbor', 'PR 511 checks finish', calendar.atTime(calendar.addDays(today, 1), 12, 0), [{ source: 'github', event: 'ci_finished' }])
  runs.sort((a, b) => b.createdAt - a.createdAt)

  return {
    pictures,
    /** What `orca <args> --json` answers. */
    async orcaJson([area, command, ...rest]) {
      if (area === 'bot') return { bots }
      if (command === 'list') return { automations }
      const cursor = rest[rest.indexOf('--cursor') + 1]
      const from = rest.includes('--cursor') ? runs.findIndex((run) => `${run.createdAt}:${run.id}` === cursor) + 1 : 0
      const page = runs.slice(from, from + 100)
      const last = page.at(-1)
      return { runs: page, nextCursor: from + 100 < runs.length ? `${last.createdAt}:${last.id}` : null }
    }
  }
}
