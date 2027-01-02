// Each bot's picture and color, as one stylesheet: a chip then only needs a class, however many
// times its bot is on the page. Uploaded pictures are shrunk once and the small copy is saved.
const SAVED = 'bot-calendar:picture:'
/** Twice the largest size drawn. */
const SIZE = 80

// The main hue of each mascot, found the way `mainHue` finds an upload's.
const MASCOT_HUES = {
  A1: 211, B1: 183, D1: 50, E1: 21, F1: 185, G1: 18, H1: 204, H2: 34, I1: 59, J1: 21,
  K2: 43, L2: 37, M1: 329, N1: 185, O1: 21, P3: 21, Q1: 187, R3: 293, S2: 191, T1: 70
}

/** Keeps a bot's color away from the red that means a run failed. */
const awayFromRed = (hue) => (hue < 18 ? 18 : hue > 340 ? 335 : hue)

/** The hue most of the picture's color is, from RGBA pixels. Null for a gray picture. */
export function mainHue(pixels) {
  let x = 0
  let y = 0
  let total = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255]
    const max = Math.max(r, g, b)
    const range = max - Math.min(r, g, b)
    if (pixels[i + 3] < 128 || range === 0) continue
    const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4
    // Vivid, bright pixels decide; skin tones and shadows barely count.
    const weight = (range / max) ** 2 * max
    x += Math.cos((sector * Math.PI) / 3) * weight
    y += Math.sin((sector * Math.PI) / 3) * weight
    total += weight
  }
  if (total < pixels.length / 4 / 50) return null
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)
}

/** A steady hue for a bot with no picture to take one from. */
function hueOf(id) {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.codePointAt(0)) >>> 0
  return hash % 360
}

const isDark = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18
}

export function createPictures({ request, storage, sheet, onNew }) {
  const classes = new Map()
  const uploads = new Map()
  let css = ''

  const classOf = (owner) => {
    let name = classes.get(owner)
    if (!name) classes.set(owner, (name = `o${classes.size}`))
    return name
  }

  const saved = (id, version) => {
    let upload = uploads.get(id)
    if (!upload) {
      try {
        upload = JSON.parse(storage.getItem(SAVED + id))
      } catch {
        upload = null
      }
      if (upload) uploads.set(id, upload)
    }
    return upload?.version === version ? upload : null
  }

  const rule = ({ id, picture }) => {
    let hue = null
    let face = ''
    if (picture?.mascot in MASCOT_HUES) {
      const color = picture.color ?? '#b3dbf4'
      const rim = isDark(color) ? `,url("mascots/${picture.mascot}-rim.webp")` : ''
      hue = MASCOT_HUES[picture.mascot]
      face = `background-color:${color};background-image:url("mascots/${picture.mascot}.webp")${rim}`
    } else if (picture?.upload) {
      const upload = saved(id, picture.upload)
      if (upload) {
        hue = upload.hue
        face = `background-image:url("${upload.url}")`
      }
    }
    const name = classOf(id)
    return `.${name}{--hue:${awayFromRed(hue ?? hueOf(id))}}${face ? `.face.${name}{${face}}` : ''}`
  }

  const shrink = async (bot) => {
    const parts = []
    let offset = 0
    let size = 1
    while (offset < size) {
      const piece = await request('picture', { bot: bot.id, offset })
      if (!piece?.data) return null
      const bytes = Uint8Array.from(atob(piece.data), (char) => char.charCodeAt(0))
      parts.push(bytes)
      offset += bytes.length
      size = piece.size
    }
    const image = await createImageBitmap(new Blob(parts), { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: 'high' })
    const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE })
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0)
    image.close()
    const hue = mainHue(context.getImageData(0, 0, SIZE, SIZE).data)
    return { version: bot.picture.upload, hue, url: canvas.toDataURL('image/webp', 0.86) }
  }

  return {
    classOf,

    /** Whether the bot has a picture to draw; without one its chip shows a letter. */
    has: ({ id, picture }) => Boolean(picture?.mascot in MASCOT_HUES || (picture?.upload && saved(id, picture.upload))),

    apply(owners) {
      const next = owners.map(rule).join('')
      if (next !== css) sheet.replaceSync((css = next))
    },

    /** Fetches the uploads not saved yet, one at a time so they never hold up the calendar. */
    async load(bots) {
      for (const bot of bots) {
        if (!bot.picture?.upload || saved(bot.id, bot.picture.upload)) continue
        const upload = await shrink(bot).catch(() => null)
        if (!upload) continue
        uploads.set(bot.id, upload)
        try {
          storage.setItem(SAVED + bot.id, JSON.stringify(upload))
        } catch {
          // Shown now, fetched again next time.
        }
        onNew()
      }
    }
  }
}
