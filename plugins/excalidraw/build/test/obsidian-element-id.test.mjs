import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { adaptExcalidraw } from '../excalidraw-patches.mjs'
import { decodeScene, encodeScene } from '../src/scene-sync.js'

test('new Excalidraw IDs can address text by its Obsidian block ID', () => {
  const dist = join(import.meta.dirname, '../node_modules/@excalidraw/excalidraw/dist/prod')
  const factory = /\(\)=>(\w+)\(\)\?`id\$\{\w+\+\+\}`:(\w+)\(\)/
  const file = readdirSync(dist).filter((name) => name.endsWith('.js')).map((name) => join(dist, name))
    .find((path) => factory.test(readFileSync(path, 'utf8')))
  const [original, testEnv, idFunction] = factory.exec(readFileSync(file, 'utf8'))
  let loadProductionChunk
  adaptExcalidraw().plugin.setup({
    onResolve() {},
    onLoad({ filter }, load) {
      if (filter.test(file)) {
        loadProductionChunk = load
      }
    }
  })
  const { contents } = loadProductionChunk({ path: file })
  const generator = /const orcaObsidianId=[^;]+;/.exec(contents)[0]
  const factoryStart = contents.indexOf(original.slice(0, -(idFunction.length + 2)))
  const patchedFactory = contents.slice(factoryStart, contents.indexOf(';', factoryStart))
  const document = { documentElement: { dataset: { document: 'markdown' } } }
  const { customAlphabet: orcaAlphabet, nanoid } = createRequire(file)('nanoid')
  const addElementId = runInNewContext(`${generator}\n(${patchedFactory})`, {
    document, orcaAlphabet, [testEnv]: () => false, [idFunction]: nanoid
  })

  const id = addElementId()
  assert.match(id, /^[A-Za-z0-9]{8}$/)
  const note = decodeScene('', { markdown: true })
  const element = { type: 'text', text: 'New text', id }
  const saved = encodeScene({ ...note, elements: [element] }, ({ elements }) =>
    JSON.stringify({ type: 'excalidraw', version: 2, elements })
  ).text
  assert.ok(saved.includes(`New text ^${id}\n`))
  assert.equal(decodeScene(saved).elements[0].id, id)
  delete document.documentElement.dataset.document
  assert.equal(addElementId().length, 21)
})
