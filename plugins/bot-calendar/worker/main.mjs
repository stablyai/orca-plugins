// Answers the calendar page. It keeps nothing between requests: the page holds the saved copy, so
// this can stop whenever Orca likes and does no work while the page is closed.
import { createHash } from 'node:crypto'
import { createBotFolders } from './bot-folders.mjs'
import { openLink } from './open-link.mjs'
import { createOrcaCli } from './orca-cli.mjs'
import { projectAutomation, projectBot, projectRun } from './project.mjs'

const RUNS_PER_PAGE = 100
/** Orca refuses an answer over 1 MiB, quotes escaped. */
const ANSWER_BYTES = 600 * 1024
const BOT_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const CURSOR = /^\d{1,16}:[\w-]{1,64}$/

// Answers go out as one string. Orca caps an answer's object count, which a long list would reach.
const pack = (value) => JSON.stringify(value)

const invalid = (message) => Object.assign(new Error(message), { code: 'invalid_params' })

export function createHandlers({ host, orcaJson, folders, openLink }) {
  return {
    /** `{ text, next }`: as many as fit in one answer, and where to go on when there are more. */
    async automations(input, { signal }) {
      const from = input?.from ?? 0
      if (!Number.isSafeInteger(from) || from < 0) throw invalid('from')
      const { automations } = await orcaJson(['automations', 'list'], { signal })
      const rows = []
      let bytes = 0
      let next = from
      for (; next < automations.length; next++) {
        const row = pack(projectAutomation(automations[next]))
        bytes += Buffer.byteLength(row) + 1
        if (bytes > ANSWER_BYTES && rows.length) break
        rows.push(row)
      }
      return { text: `[${rows.join(',')}]`, next: next < automations.length ? next : null }
    },

    async bots(_input, { signal }) {
      const [{ bots }, pictures] = await Promise.all([
        orcaJson(['bot', 'list'], { signal }),
        folders.pictures()
      ])
      return pack(bots.map((bot) => ({ ...projectBot(bot), picture: pictures.get(bot.id) ?? null })))
    },

    async runs(input, { signal }) {
      const cursor = input?.cursor ?? null
      if (cursor !== null && !CURSOR.test(cursor)) throw invalid('cursor')
      const args = ['automations', 'runs', '--limit', String(RUNS_PER_PAGE)]
      const page = await orcaJson(cursor ? [...args, '--cursor', cursor] : args, { signal })
      return pack({ runs: page.runs.map(projectRun), next: page.nextCursor ?? null })
    },

    /** A mark that changes when a schedule or a last run does, without starting a process. */
    async pulse() {
      const { automations, truncated } = await host.call('automation.list', {})
      const rows = automations.map((a) => [a.id, a.name, a.enabled, a.schedule, a.nextRunAt, a.lastRunAt])
      return { mark: createHash('sha1').update(pack(rows)).digest('base64'), truncated }
    },

    async picture(input) {
      const offset = input?.offset ?? 0
      if (typeof input?.bot !== 'string' || !Number.isSafeInteger(offset) || offset < 0) throw invalid('picture')
      return folders.picture(input.bot, offset)
    },

    /** Shows a bot in Orca, through the link Orca itself puts on a bot's posts. */
    async openBot(input) {
      if (!BOT_ID.test(input?.bot ?? '')) throw invalid('bot')
      await openLink(`orca://bot/${input.bot}`)
      return true
    },

    /** Orca asks the person first when this plugin didn't create the automation. */
    async setEnabled(input) {
      if (typeof input?.id !== 'string' || typeof input?.enabled !== 'boolean') throw invalid('setEnabled')
      return host.call('automation.update', { automationId: input.id, enabled: input.enabled })
    }
  }
}

export default function activate(orca) {
  const handlers = createHandlers({
    host: orca.host,
    orcaJson: createOrcaCli(),
    folders: createBotFolders(),
    openLink
  })
  for (const [name, handler] of Object.entries(handlers)) {
    orca.panels.handle(name, async (input, context) => {
      try {
        return await handler(input, context)
      } catch (error) {
        if (!context.signal?.aborted) orca.log(`${name}: ${error?.message ?? error}`)
        throw error
      }
    })
  }
}
