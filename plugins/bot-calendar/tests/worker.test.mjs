import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { botsRoot, createBotFolders, PICTURE_CHUNK } from '../worker/bot-folders.mjs'
import { createHandlers } from '../worker/main.mjs'
import { openLink } from '../worker/open-link.mjs'
import { createOrcaCli } from '../worker/orca-cli.mjs'
import { projectAutomation, projectPicture, projectRun } from '../worker/project.mjs'

const handlers = (more) => createHandlers({ host: {}, orcaJson: async () => ({}), folders: {}, ...more })

test('prompts, transcripts and run output never leave the worker', async () => {
  const secret = 'SECRET'
  const orcaJson = async ([, command]) =>
    command === 'list'
      ? { automations: [{ id: 'a', name: 'n', prompt: secret, precheck: { command: secret }, extraAgentArgs: secret, enabled: true }] }
      : { runs: [{ id: 'r', automationId: 'a', createdAt: 1, status: 'completed', outputSnapshot: { content: secret } }], nextCursor: null }
  const { automations, runs } = handlers({ orcaJson })
  const answers = [await automations({}, {}), await runs({}, {})]
  assert.ok(answers.every((answer) => !JSON.stringify(answer).includes(secret)))
})

test('a scheduled run is shown at its time, others when they started', () => {
  const run = { id: 'r', automationId: 'a', scheduledFor: 1, createdAt: 2, startedAt: 3, status: 'completed', title: 't' }
  assert.equal(projectRun({ ...run, trigger: 'scheduled' })[2], 1)
  assert.equal(projectRun({ ...run, trigger: 'event' })[2], 3)
  assert.deepEqual(projectRun({ ...run, trigger: 'manual', error: 'Broke' }), ['r', 'a', 3, 'completed', 't', 'Broke'])
})

test('a one-time run that also waits for an event has no time', () => {
  assert.equal(projectAutomation({ id: 'a', once: { by: 5 } }).once, 5)
  assert.equal(projectAutomation({ id: 'a', once: { by: 5 }, on: [{ source: 'github' }] }).once, null)
})

test('reads mascots, uploads and emoji, and nothing else', () => {
  assert.deepEqual(projectPicture({ avatar: 'mascot:A1', avatarColor: '#1f2126' }), { mascot: 'A1', color: '#1f2126' })
  assert.deepEqual(projectPicture({ avatar: 'mascot:A1', avatarColor: 'red;}' }), { mascot: 'A1', color: null })
  assert.deepEqual(projectPicture({ avatar: 'upload:ab12' }), { upload: 'ab12' })
  assert.deepEqual(projectPicture({ avatar: '🦈' }), { emoji: '🦈' })
  for (const avatar of ['mascot:../x', 'upload:../../x', undefined, 7]) assert.equal(projectPicture({ avatar }), null)
})

test('only a cursor Orca gave is passed on', async () => {
  const asked = []
  const { runs } = handlers({ orcaJson: async (args) => (asked.push(args), { runs: [] }) })
  await runs({ cursor: '1798884176327:74431d96-70ae' }, {})
  assert.deepEqual(asked[0].slice(-2), ['--cursor', '1798884176327:74431d96-70ae'])
  for (const cursor of ['--help', '1:a b', '1:a&calc', 5]) await assert.rejects(runs({ cursor }, {}), { code: 'invalid_params' })
})

test('the mark changes with a schedule, not with a prompt', async () => {
  const list = [{ id: 'a', name: 'n', prompt: 'p', enabled: true, schedule: '0 9 * * *', nextRunAt: 1, lastRunAt: 0 }]
  const { pulse } = handlers({ host: { call: async () => ({ automations: list, truncated: false }) } })
  const { mark } = await pulse()
  list[0].prompt = 'q'
  assert.equal((await pulse()).mark, mark)
  list[0].lastRunAt = 1
  assert.notEqual((await pulse()).mark, mark)
})

test('pausing goes through Orca, which asks the person', async () => {
  const calls = []
  const { setEnabled } = handlers({ host: { call: async (...call) => (calls.push(call), { updated: false, reason: 'cancelled' }) } })
  assert.deepEqual(await setEnabled({ id: 'a', enabled: false }), { updated: false, reason: 'cancelled' })
  assert.deepEqual(calls, [['automation.update', { automationId: 'a', enabled: false }]])
  await assert.rejects(setEnabled({ id: 'a' }), { code: 'invalid_params' })
})

test('runs the command of its own Orca', async () => {
  const answerWith = (stdout, error = null) => (file, args, options, done) => (seen.push([file, args, options.shell]), done(error, stdout))
  const seen = []
  const env = { ORCA_CLI_COMMAND: '/Applications/Orca.app/orca' }
  const cli = createOrcaCli({ run: answerWith('{"ok":true,"result":{"bots":[]}}'), env, platform: 'darwin' })
  assert.deepEqual(await cli(['bot', 'list']), { bots: [] })
  const windows = { ORCA_CLI_COMMAND: 'C:\\Program Files\\Orca\\orca.cmd' }
  await createOrcaCli({ run: answerWith('{}'), env: windows, platform: 'win32' })(['bot', 'list'])
  assert.deepEqual(seen, [
    ['/Applications/Orca.app/orca', ['bot', 'list', '--json'], false],
    ['"C:\\Program Files\\Orca\\orca.cmd"', ['bot', 'list', '--json'], true]
  ])
  const failed = createOrcaCli({ run: answerWith('{"ok":false,"error":{"message":"Orca is not running"}}', new Error('exit 1')), env })
  await assert.rejects(failed(['bot', 'list']), /Orca is not running/)
})

test('finds pictures by bot id and sends a large one in pieces', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'bot-calendar-'))
  t.after(() => rm(root, { recursive: true }))
  const image = Buffer.alloc(PICTURE_CHUNK + 10, 7)
  await mkdir(path.join(root, 'one'))
  await mkdir(path.join(root, 'broken'))
  await writeFile(path.join(root, 'one', 'bot.json'), '{"id":"b1","avatar":"upload:aa"}')
  await writeFile(path.join(root, 'one', 'avatar.png'), image)
  await writeFile(path.join(root, 'broken', 'bot.json'), '{')
  const folders = createBotFolders(root)
  const first = await folders.picture('b1', 0)
  const second = await folders.picture('b1', PICTURE_CHUNK)
  assert.deepEqual(Buffer.concat([first, second].map(({ data }) => Buffer.from(data, 'base64'))), image)
  assert.equal(await folders.picture('../one', 0), null)
  assert.deepEqual([...(await folders.pictures())], [['b1', { upload: 'aa' }]])
  assert.deepEqual([...(await createBotFolders(path.join(root, 'nowhere')).pictures())], [])
})

test('standard profiles share one bots folder', () => {
  const home = path.join(path.sep, 'home', 'me')
  assert.equal(botsRoot({ env: {}, home }), path.join(home, '.orca', 'bots'))
  assert.equal(botsRoot({ env: { ORCA_USER_DATA_PATH: path.join(home, 'Library', 'orca') }, home }), path.join(home, '.orca', 'bots'))
  const own = path.join(path.sep, 'tmp', 'try-it')
  assert.equal(botsRoot({ env: { ORCA_USER_DATA_PATH: own }, home }), path.join(own, 'bots'))
})

test('a long list goes out in parts that fit, and together have everything', async () => {
  const list = Array.from({ length: 6000 }, (_, i) => ({ id: `id-${i}`, name: 'é'.repeat(150), enabled: true }))
  const { automations } = handlers({ orcaJson: async () => ({ automations: list }) })
  const ids = []
  for (let from = 0; from !== null; ) {
    const { text, next } = await automations({ from }, {})
    assert.ok(Buffer.byteLength(JSON.stringify(text)) < 1024 * 1024)
    ids.push(...JSON.parse(text).map(({ id }) => id))
    from = next
  }
  assert.deepEqual(ids, list.map(({ id }) => id))
})

test('a skip that repeated carries its last time', () => {
  const run = { id: 'r', automationId: 'a', trigger: 'scheduled', scheduledFor: 1, createdAt: 1, status: 'skipped_missed', title: 't', error: 'No host' }
  assert.deepEqual(projectRun({ ...run, occurrenceCount: 3, lastOccurrenceAt: 9 }), ['r', 'a', 1, 'skipped_missed', 't', 'No host', 9])
  assert.equal(projectRun(run).length, 6)
})

test('opens only a bot’s own link, without a shell', async () => {
  const opened = []
  const { openBot } = handlers({ openLink: async (link) => opened.push(link) })
  await openBot({ bot: '33de0087-7b72-4f58-b8d8-73e846bab799' })
  assert.deepEqual(opened, ['orca://bot/33de0087-7b72-4f58-b8d8-73e846bab799'])
  for (const bot of ['../x', '33de0087-7b72-4f58-b8d8-73e846bab799?x=1', undefined, 5]) await assert.rejects(openBot({ bot }), { code: 'invalid_params' })
  const ran = []
  for (const platform of ['darwin', 'win32', 'linux']) {
    await openLink('orca://bot/x', { platform, run: (file, args, options, done) => (ran.push([file, args.at(-1), options.shell]), done(null)) })
  }
  assert.deepEqual(ran, [['open', 'orca://bot/x', undefined], ['rundll32.exe', 'orca://bot/x', undefined], ['xdg-open', 'orca://bot/x', undefined]])
})
