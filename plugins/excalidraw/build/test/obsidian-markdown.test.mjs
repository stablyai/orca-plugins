import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import LZString from 'lz-string'
import { mockEditorHost } from './orca-testing/orca-testing.mjs'
import { decodeScene, editedScene, encodeScene, openSceneSession } from '../src/scene-sync.js'
const text = { id: 'text0001', type: 'text', text: 'Rendered text', originalText: 'Test\nmultiline 🌱' }
const deleted = { id: 'text0002', type: 'text', text: 'Deleted text', isDeleted: true }
const image = { id: 'image001', type: 'image', fileId: 'file001' }
const drawing = {
  type: 'excalidraw', version: 2, source: 'https://example.com/excalidraw',
  elements: [text, image], appState: { viewBackgroundColor: '#abcdef', zoom: { value: 0.75 } }, files: { file001: { dataURL: 'data:image/png;base64,AA==' } }
}
const serialize = ({ elements, appState, files }) => JSON.stringify({
  type: 'excalidraw', version: 2, source: 'local', elements, appState: { viewBackgroundColor: appState.viewBackgroundColor }, files
})
const header = '---\nexcalidraw-plugin: parsed\ntags: [excalidraw]\n---\n==Switch to Excalidraw view==\n\n# Excalidraw Data\n\n'
const extras = '## Element Links\ntext0001: [[Other note]]\n\n## Embedded Files\nfile001: [[Images/image.png]]\n\n'
const textSection = '## Text Elements\nTest\nmultiline 🌱 ^text0001\n\n'
const prefix = `${header}${textSection}${extras}%%\n## Drawing\n`
const suffix = '\n```\n%%\n\nThis paragraph is not part of the drawing.\n'
const note = (tag, json, before = prefix) => `${before}\`\`\`${tag}\n${tag === 'compressed-json' ? LZString.compressToBase64(json) : json}${suffix}`
const stripBody = (markdown) => markdown.replace(/(```(?:compressed-json|json)\r?\n)[\s\S]*?(\r?\n```)/, '$1$2')

for (const tag of ['json', 'compressed-json']) {
  test(`round-trips an Obsidian ${tag} drawing, preserving the scene and surrounding Markdown`, () => {
    const original = note(tag, JSON.stringify(drawing))
    const decoded = decodeScene(original)
    assert.deepEqual(decoded, {
      format: 'markdown', elements: drawing.elements, appState: drawing.appState, files: drawing.files,
      source: drawing.source, markdown: original, compressed: tag === 'compressed-json'
    })
    const saved = encodeScene(decoded, serialize).text
    assert.equal(stripBody(saved), stripBody(original))
    assert.deepEqual(decodeScene(saved), { ...decoded, markdown: saved })
  })
}

test('changing an Orca canvas setting keeps Obsidian-specific settings', () => {
  const original = decodeScene(note('json', JSON.stringify(drawing)))
  const edited = editedScene(original, { appState: { viewBackgroundColor: '#fedcba' } })
  const saved = encodeScene(edited, serialize).text
  assert.deepEqual(decodeScene(saved).appState, { viewBackgroundColor: '#fedcba', zoom: { value: 0.75 } })
})

test('saving regenerates text in scene order, with originalText, multiline content, and no deleted text', () => {
  const original = note('json', JSON.stringify(drawing))
  const value = decodeScene(original)
  const saved = encodeScene({ ...value, elements: [
    { id: 'text0003', type: 'text', text: 'Fallback' },
    deleted,
    { ...text, originalText: 'First line\n\nLast line' },
    image
  ] }, serialize).text
  assert.equal(stripBody(saved), stripBody(original).replace(textSection, '## Text Elements\nFallback ^text0003\n\nFirst line\n\nLast line ^text0001\n\n'))
})

test('a text line starting with "## " or "%%" stays in Text Elements across repeated saves', () => {
  const heading = { ...text, originalText: 'Intro\n## Heading\n%%\nOutro' }
  const section = '## Text Elements\nIntro\n## Heading\n%%\nOutro ^text0001\n\n'
  for (const before of [prefix, `${header}${textSection}%%\n## Drawing\n`]) {
    const original = note('json', JSON.stringify(drawing), before)
    const once = encodeScene({ ...decodeScene(original), elements: [heading, image] }, serialize).text
    assert.equal(stripBody(once), stripBody(original).replace(textSection, section))
    assert.equal(encodeScene(decodeScene(once), serialize).text, once)
  }
})

test('adds the text section before the drawing comment without duplicating the data heading', () => {
  const bare = '%%\n## Drawing\n'
  for (const before of ['', header]) {
    const original = note('json', JSON.stringify(drawing), before + bare)
    const saved = encodeScene(decodeScene(original), serialize).text
    const expected = `${before || '# Excalidraw Data\n\n'}${textSection}`
    assert.equal(stripBody(saved), stripBody(note('json', '', expected + bare)))
  }
})

test('compressed output uses 256-character chunks separated by blank CRLF lines', () => {
  const value = decodeScene(note('compressed-json', JSON.stringify(drawing)).replaceAll('\n', '\r\n'))
  const elements = Array.from({ length: 100 }, (_, index) => ({ ...text, id: `text${index}`, originalText: `Line ${index}\nnext` }))
  const saved = encodeScene({ ...value, elements }, serialize).text
  assert.doesNotMatch(saved, /(?<!\r)\n/)
  const body = /```compressed-json\r\n([\s\S]*?)\r\n```/.exec(saved)[1]
  const chunks = body.split('\r\n\r\n')
  assert.ok(chunks.length > 1)
  assert.ok(chunks.slice(0, -1).every((chunk) => /^[A-Za-z0-9+/=]{256}$/.test(chunk)))
  assert.match(chunks.at(-1), /^[A-Za-z0-9+/=]{1,256}$/)
  assert.deepEqual(decodeScene(saved).elements, elements)
})

test('a blank Markdown document is a blank scene and encodes as a valid note', () => {
  assert.equal(decodeScene('').format, 'json')
  const blank = decodeScene('', { markdown: true })
  assert.deepEqual(blank.elements, [])
  const saved = encodeScene(blank, serialize).text
  assert.match(saved, /^---\n\nexcalidraw-plugin: parsed\ntags: \[excalidraw\]\n\n---\n\n# Excalidraw Data\n\n## Text Elements\n\n%%\n## Drawing\n```compressed-json\n/)
  assert.deepEqual(decodeScene(saved).elements, [])
})

let host
for (const kind of ['json', 'compressed-json']) {
  test(`reports an unreadable ${kind} body instead of opening a blank drawing`, () => {
    const invalid = `${header}%%\n## Drawing\n\`\`\`${kind}\n${suffix}`
    const value = decodeScene(invalid)
    assert.equal(value.format, 'markdown')
    assert.match(value.error, /drawing/i)
  })
}
afterEach(() => host?.dispose())

test('the Markdown editor flushes edits to a new note through the Orca document session', async () => {
  host = mockEditorHost({ text: '' })
  const doc = await openSceneSession(serialize, { markdown: true })
  await host.flush()
  assert.equal(host.text, '')
  doc.change({ ...doc.value, elements: [text] })
  await host.flush()
  assert.match(host.text, /## Text Elements\nTest\nmultiline 🌱 \^text0001/)
  assert.deepEqual(decodeScene(host.text).elements, [text])
})
