// What the page gets from Orca's answers. `orca automations list` carries every prompt and
// `orca automations runs` every transcript, megabytes the page never shows, so only the fields the
// calendar draws leave the worker.

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '')
const number = (value) => (Number.isFinite(value) ? value : null)

export function projectAutomation(a) {
  const byEvent = Array.isArray(a.on) && a.on.length > 0
  return {
    id: a.id,
    name: text(a.name, 200),
    bot: a.bot?.botId ?? null,
    agent: text(a.agentId, 60),
    on: a.enabled === true,
    rule: text(a.rrule, 500) || null,
    tz: text(a.timezone, 64) || null,
    from: number(a.dtstart),
    // A one-time run's time. With events too, that time is only how long it waits for them.
    once: !byEvent && a.once ? number(a.once.by) : null
  }
}

// Scheduled runs start up to three minutes after their time so they don't all start at once; the
// calendar shows the time they were scheduled for.
export function runTime(run) {
  const started = run.startedAt ?? run.createdAt
  return run.trigger === 'scheduled' ? (run.scheduledFor ?? started) : started
}

export function projectRun(run) {
  // The name is for a run whose automation has been deleted since.
  const row = [run.id, run.automationId, runTime(run), run.status, text(run.title, 120)]
  const error = text(run.error, 200)
  // Orca keeps the same skip, time after time, as one run with the time of the last.
  const last = run.occurrenceCount > 1 ? number(run.lastOccurrenceAt) : null
  return last ? [...row, error, last] : error ? [...row, error] : row
}

export function projectBot(bot) {
  return { id: bot.id, name: text(bot.name, 120), paused: bot.paused === true }
}

const MASCOT = /^mascot:([A-Z]\d)$/
const UPLOAD = /^upload:([\w-]{1,64})$/
const COLOR = /^#[0-9a-f]{6}$/

/** A bot's picture, from the `bot.json` in its folder. */
export function projectPicture(file) {
  const avatar = typeof file?.avatar === 'string' ? file.avatar : ''
  const mascot = MASCOT.exec(avatar)
  if (mascot) return { mascot: mascot[1], color: COLOR.test(file.avatarColor ?? '') ? file.avatarColor : null }
  const upload = UPLOAD.exec(avatar)
  if (upload) return { upload: upload[1] }
  return avatar && avatar.length <= 16 && !avatar.includes(':') ? { emoji: avatar } : null
}
