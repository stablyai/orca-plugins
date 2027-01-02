import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test from 'node:test'
import { createPictures, mainHue } from '../panel/pictures.js'

const pixels = (...colors) => Uint8ClampedArray.from(colors.flatMap(([color, count]) => Array.from({ length: count }, () => [...color, 255]).flat()))

test('the vivid color wins over gray, skin and shadow', () => {
  const blue = mainHue(pixels([[240, 240, 240], 70], [[20, 90, 230], 20], [[224, 190, 170], 30]))
  assert.ok(Math.abs(blue - 220) < 5, `${blue}`)
  assert.equal(mainHue(pixels([[120, 120, 120], 100])), null)
})

test('one rule per bot, with every mascot’s files there', () => {
  const sheet = { replaceSync: (css) => (sheet.css = css) }
  const pictures = createPictures({ storage: { getItem: () => null }, sheet })
  const files = readdirSync(new URL('../panel/mascots', import.meta.url))
  const ids = files.filter((file) => !file.includes('-rim')).map((file) => file.replace('.webp', ''))
  pictures.apply(ids.map((id) => ({ id, picture: { mascot: id, color: '#1f2126' } })))
  const used = [...sheet.css.matchAll(/mascots\/([\w-]+\.webp)/g)].map(([, file]) => file)
  assert.deepEqual(used.sort(), files.sort())
})

test('a failed run’s red is never a bot’s color', () => {
  const sheet = { replaceSync: (css) => (sheet.css = css) }
  const pictures = createPictures({ storage: { getItem: () => null }, sheet })
  pictures.apply(Array.from({ length: 300 }, (_, i) => ({ id: `bot-${i}`, picture: null })))
  for (const [, hue] of sheet.css.matchAll(/--hue:(\d+)/g)) assert.ok(hue >= 18 && hue <= 340)
})
