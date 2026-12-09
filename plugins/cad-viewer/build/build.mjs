// Builds ../editor:
//   index.html                 the viewer page, with its stylesheet inline;
//   assets/editor-<hash>.js    the viewer code, Three.js, and fflate bundled offline.
// Also writes ../THIRD_PARTY_NOTICES.txt, then runs tests in test/.
// Usage: npm ci --ignore-scripts && node build.mjs
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const HERE = import.meta.dirname
const PLUGIN = path.resolve(HERE, '..')
const EDITOR = path.join(PLUGIN, 'editor')
const NOTICES = path.join(PLUGIN, 'THIRD_PARTY_NOTICES.txt')
const MAX_FILE_BYTES = 1024 * 1024

// Deduplicate Three.js's vendored fflate.module.js onto the top-level fflate package.
const dedupeFflatePlugin = {
  name: 'dedupe-fflate',
  setup(b) {
    b.onResolve({ filter: /fflate\.module\.js$/ }, () => ({
      path: path.join(HERE, 'node_modules', 'fflate', 'esm', 'browser.js')
    }))
  }
}

const page = await build({
  entryPoints: { editor: path.join(HERE, 'src', 'main.js') },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'esm',
  target: 'chrome120',
  minify: true,
  legalComments: 'none',
  metafile: true,
  logLevel: 'warning',
  absWorkingDir: HERE,
  outdir: path.join(EDITOR, 'assets'),
  entryNames: '[name]-[hash]',
  plugins: [dedupeFflatePlugin]
})

const pageFile = path.basename(page.outputFiles[0].path)
const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>CAD Viewer</title>
<style>
${readFileSync(path.join(HERE, 'src', 'page.css'), 'utf8').trim()}
</style>
<script type="module" src="./assets/${pageFile}"></script>
</head>
<body>
<div id="viewport">
  <canvas id="triad" aria-hidden="true"></canvas>
  <div id="tooltip" role="tooltip" hidden></div>
  <div id="message" hidden><div class="box"><h1></h1><p></p></div></div>
</div>
</body>
</html>
`

const written = [
  { file: path.join(EDITOR, 'index.html'), bytes: Buffer.from(html) },
  ...page.outputFiles.map((file) => ({ file: file.path, bytes: Buffer.from(file.contents) }))
]

for (const { file, bytes } of written) {
  if (file.endsWith('.js') && /\beval\s*\(|\bnew\s+Function\s*\(/.test(bytes.toString())) {
    throw new Error(`${path.relative(EDITOR, file)} uses eval or new Function, which the frame CSP refuses`)
  }
  if (bytes.length > MAX_FILE_BYTES) {
    throw new Error(`${path.relative(EDITOR, file)} is ${bytes.length} bytes; the catalog takes at most ${MAX_FILE_BYTES}`)
  }
}

rmSync(EDITOR, { recursive: true, force: true })
for (const { file, bytes } of written) {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, bytes)
}

const inputs = Object.keys(page.metafile.inputs)
const packages = [
  ...new Set(
    inputs
      .filter((input) => input.includes('node_modules/'))
      .map((input) => /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(input)[1])
  )
].sort()

if (packages.join(',') !== 'fflate,three') {
  throw new Error(`unexpected bundled packages: ${packages.join(', ')} (expected fflate,three)`)
}

const noticeSections = packages.map((pkgName) => {
  const pkgDir = path.join(HERE, 'node_modules', pkgName)
  const pkg = JSON.parse(readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  const license = readFileSync(path.join(pkgDir, 'LICENSE'), 'utf8').trim()
  return `${pkg.name}@${pkg.version} (${pkg.license}): editor/assets/${pageFile}\n\n${license}`
})

writeFileSync(
  NOTICES,
  `The CAD Viewer editor in editor/ bundles the following MIT-licensed software.\n\n` +
    noticeSections.join(`\n\n${'='.repeat(78)}\n\n`) +
    '\n'
)

const totalBytes = written.reduce((sum, { bytes }) => sum + bytes.length, 0)
console.log(`editor/: ${written.length} files, ${totalBytes} bytes (${pageFile}: ${page.outputFiles[0].contents.length} bytes)`)
execFileSync(process.execPath, ['--test', 'test/*.test.mjs'], { cwd: HERE, stdio: 'inherit' })
