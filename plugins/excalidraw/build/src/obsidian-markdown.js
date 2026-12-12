import LZString from 'lz-string'

const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*\r?$/m
const DRAWING = /^( {0,3}##[ \t]+Drawing[ \t]*\r?\n(?:[ \t]*\r?\n)* {0,3}```(compressed-json|json)[ \t]*\r?\n)([\s\S]*?)^ {0,3}```[ \t]*\r?$/m
const TEXT_HEADING = /^## Text Elements[ \t]*\r?\n/m
// Why only Obsidian's own headings: a multi-line text element can have a line starting with "## " or a
// "%%" line. The "%%" that opens the drawing comment is DRAWING_COMMENT, the last line before Drawing.
const SECTION_END = /^ {0,3}##[ \t]+(?:Element Links|Embedded Files|Drawing)[ \t]*\r?$/m
const DRAWING_COMMENT = /^%%[ \t]*\r?\n(?:[ \t]*\r?\n)*(?![\s\S])/m
const DATA_HEADING = /^# Excalidraw Data[ \t]*\r?$/m

export function findObsidianDrawing(markdown) {
  return DRAWING.exec(markdown)
}

export function hasObsidianFrontmatter(markdown) {
  const frontmatter = FRONTMATTER.exec(markdown)
  return frontmatter?.index === 0 && /^excalidraw-plugin[ \t]*:/m.test(frontmatter[1])
}

export function readObsidianDrawing(drawing) {
  const [, , kind, body] = drawing
  const compressed = kind === 'compressed-json'
  const json = compressed ? LZString.decompressFromBase64(body.replace(/\s+/g, '')) : body
  if (!json?.trim()) {
    throw new Error('the Markdown drawing block is empty or unreadable')
  }
  return { json, compressed }
}

function writeTextElements(markdown, elements, eol) {
  const entries = elements
    .filter((element) => element.type === 'text' && !element.isDeleted)
    .map((element) => `${(element.originalText ?? element.text).replace(/\r\n|\n/g, eol)} ^${element.id}`)
  const text = entries.length ? `${entries.join(eol + eol)}${eol}${eol}` : eol
  const heading = TEXT_HEADING.exec(markdown)
  if (heading) {
    const start = heading.index + heading[0].length
    const tail = markdown.slice(start)
    const ends = [SECTION_END.exec(tail), DRAWING_COMMENT.exec(tail)].filter(Boolean).map((match) => match.index)
    return markdown.slice(0, start) + text + (ends.length ? tail.slice(Math.min(...ends)) : '')
  }
  if (!entries.length) {
    return markdown
  }
  const insert = DRAWING_COMMENT.exec(markdown)?.index ?? markdown.length
  const dataHeading = DATA_HEADING.test(markdown) ? '' : `# Excalidraw Data${eol}${eol}`
  return `${markdown.slice(0, insert)}${dataHeading}## Text Elements${eol}${text}${markdown.slice(insert)}`
}

export function writeObsidianDrawing({ markdown, compressed, elements }, json) {
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n'
  const drawing = findObsidianDrawing(markdown)
  const body = compressed
    ? LZString.compressToBase64(json).match(/.{1,256}/g).join(eol + eol)
    : json.replaceAll('\n', eol)
  if (drawing) {
    const [, opening, , oldBody] = drawing
    const start = drawing.index + opening.length
    return writeTextElements(markdown.slice(0, drawing.index), elements, eol) + opening + body + eol + markdown.slice(start + oldBody.length)
  }
  const header = ['---', '', 'excalidraw-plugin: parsed', 'tags: [excalidraw]', '', '---', '', '# Excalidraw Data', '', '## Text Elements', ''].join(eol)
  return writeTextElements(header, elements, eol) + ['%%', '## Drawing', '```compressed-json', body, '```', '%%', ''].join(eol)
}
