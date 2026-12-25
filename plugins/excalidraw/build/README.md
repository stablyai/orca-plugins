# Building the Excalidraw editor

`../editor/` is generated: the editor for Orca's isolated editor frame, a page of its own at
`orca-plugin-frame://<key>/editor/index.html` in a session isolated per plugin. It may load the
plugin's own files, compile WebAssembly and start workers, and its origin is stable, so
`localStorage` persists. Every request outside the plugin's files is refused. The manifest's
`"frame": "isolated"` keeps it there: browser clients, and desktop with isolated frames switched
off, open the file in Source instead.

```sh
npm ci --ignore-scripts
node build.mjs   # also runs npm test
```

The build is deterministic: the same lockfile produces the same bytes. It also rewrites
`../THIRD_PARTY_NOTICES.txt` from the packages in the build, `subsetter-notices.txt` and
`font-notices.txt`.

Don't load `plugins/excalidraw` as an Orca development folder while `build/node_modules` exists:
Orca hashes every file of a plugin folder and refuses more than 2,000. Delete `build/node_modules`
first, or load a copy without it. Catalog installs take only the files in Git, so they are not
affected.

## Layout

- `editor/index.html`: the page. It loads the stylesheet and the entry module from `assets/`.
- `editor/markdown.html`: the same page marked `<html data-document="markdown">`, so Orca opens
  an empty `.excalidraw.md` as an Obsidian note even though the frame cannot see the filename.
- `editor/image.html`: the same page marked `<html data-document="image">`, for the
  `.excalidraw.svg` and `.excalidraw.png` editors.
- `editor/assets/`: the editor as ES module chunks (code-split), one per locale and lazily loaded
  feature (font subsetting with its worker and WebAssembly, image resizing, Mermaid), and its
  stylesheet.
- `editor/assets/fonts/`: Excalidraw's fonts. `src/frame-globals.js` points
  `EXCALIDRAW_ASSET_PATH` there.

No file may exceed 10 MiB, the most Orca reads of one plugin file.

Sources: `src/main.js` is the entry and runs `src/editor.jsx`, the React app. `src/scene-sync.js`
is the document sync (below); it has no Excalidraw import, so its tests run in Node. Nor has
`src/excalidraw-image.js`, which reads and writes the scene an SVG or PNG image carries, or
`src/picture-sync.js`, which draws an image's picture again after edits; `src/picture-render.js`
draws it with Excalidraw.

What the build changes in Excalidraw (`excalidraw-patches.mjs`), and why. Every patch fails the
build when its pattern is gone:

- `browser-fs-access` is replaced by `src/orca-file-access.js`: the frame cannot download or use
  the File System Access API, so files are saved through `orca.files.saveAs` and opened with a file
  input.
- The font subsetter's Emscripten glue builds three wrappers from source with `Function`, which
  the frame's CSP refuses (it allows `'wasm-unsafe-eval'`, not `'unsafe-eval'`); each is rewritten
  as an equivalent closure. `test/subset-glue.test.mjs` runs the rewritten subsetter with string
  evaluation disabled and compares its output with the original's. The build fails if any output
  still evaluates strings.
- Excalidraw's CDN fallback for fonts is removed: the CSP refuses it, logging a violation per font.
- pica and image-blob-reduce feature-test workers with a `data:` URL, which the CSP refuses; the
  build uses a `blob:` URL.
- New elements in Obsidian notes use eight-character alphanumeric IDs, so Obsidian can refer
  to them in **Text Elements** and element links. Existing IDs are left alone.
- The CJK font Xiaolai (12 MB) and Liberation Sans (GPL) are left out; those fall back to system
  fonts.

## Talking to Orca

The editor uses the `window.orca` API Orca injects into the frame; Orca keeps the buffer, dirty
state and saving.

- `orca.document.session({ decode, encode, merge })` (`src/scene-sync.js`) does the document sync.
  It resolves once Orca's hello brought the theme, locale and host methods and the first document
  is in, so the canvas mounts then and a dark Orca never shows a light canvas. The editor calls
  `change(scene)` when the saved part of the scene changes (elements, background and grid; not
  selection, scroll or zoom), and loads `onReplace` scenes: outside changes, and merges after a
  conflict. The session debounces edits (250 ms), keeps one in flight, answers Orca's flush before
  a save, and keeps a refused edit dirty.
- `merge(base, outside, mine)` is three-way by element id: an element this canvas changed since
  `base` (by `version` and `versionNonce`) keeps its change, everything else comes from `outside`,
  and the canvas settings merge field by field.
- The file's own `source` is kept, so saving from Orca does not rewrite it. Excalidraw normalizes a
  scene as it loads; the first change it reports after a load only sets the baseline, so opening a
  file never dirties it.
- `orca.document.setViewState(view)` (`src/view-state.js`) keeps the canvas's `scrollX`, `scrollY`
  and zoom for this tab; it never reaches the file. Every view change is posted (Excalidraw reports
  a pan at most once a frame, and Orca gives view posts their own lane); edits that leave the view
  alone post nothing. Nothing waits on a timer: Orca unloads the frame when another tab shows, so a
  pending post would be lost. The canvas mounts at `orca.document.getViewState()` instead of
  scrolling to its content. An Orca without these methods scrolls to the content.
- `orca.files.saveAs({ suggestedName, mimeType, data })`: "Save to…" and image export (PNG, SVG).
  It needs the click's activation; when an export outlasts it, a "Save…" button asks for a new
  click. It resolves `{ status: 'saved' | 'cancelled' }`.
- `orca.shell.openExternal(url)`: opens `http:`, `https:` and `mailto:` element links.

The language follows `orca.locale` (Orca's UI locale), then `navigator.language`. The library is
kept in `localStorage`, shared by every drawing and image and kept in step across tabs. So is the
theme picked in the menu (`src/theme-preference.js`): `light` or `dark` overrides Orca's theme (the
`dark` class Orca puts on `<html>`), and `system` (the default) follows it. The theme changes only
the canvas; an image's picture keeps its own dark mode (`look.dark`, below).

Orca's frames may refuse clipboard writes. Excalidraw then falls back to the copy event and
`execCommand`; if those fail too, `src/clipboard-fallback.js` keeps the copied shapes for pastes
inside the frame until it loses focus. "Copy as PNG/SVG" needs the clipboard and fails there.

## Images

The `excalidraw-svg` editor takes `.excalidraw.svg` as text, and `excalidraw-png` takes
`.excalidraw.png` as bytes (`"contentKind": "bytes"`); the format follows the content kind, so an
empty file is unambiguous. Both load `image.html`, and the session's value is
`{ format, elements, appState, files, source, image, stale, look? }`: `image` is the last picture
drawn, an SVG string or PNG bytes, and `look` the export settings picked in the main menu.

- A file in another Excalidraw format than its name says (it was renamed) decodes to its scene
  with `image: null` and `stale: true`: scene JSON in either editor, or an SVG (with its look) in
  the PNG editor. `picture-sync.js` draws it once the session is attached, so the tab turns dirty
  and the next save writes the file's own format.

- The scene is embedded as Excalidraw does (`data/encode.ts`, `data/image.ts`): JSON deflated and
  wrapped in `{ version: "1", encoding: "bstring", compressed: true, encoded }`. In an SVG that is
  base64 between `<!-- payload-start -->` and `<!-- payload-end -->` in `<metadata>`, on one line
  since Excalidraw's reader takes no line breaks. In a PNG it is a `tEXt` chunk with the keyword
  `application/vnd.excalidraw+json`, right after `IHDR` (Excalidraw reads only the first `tEXt`).
  Older payloads (plain JSON, uncompressed) are read too.
- `encode` must be synchronous and Excalidraw's export is not, so an edit is sent at once with the
  new scene embedded in the last picture and `stale: true`. `picture-sync.js` then draws the
  picture once the canvas has been idle for 300 ms, one drawing at a time, and sends it with
  `change` only while the scene is still `doc.value`. It answers `editor.flush` too, registered
  before the session so its clock starts with the save: the session sends the scene in the old
  picture at once while the newest scene is drawn, and the picture goes into the save only if
  sending it (the session's last encode and decode times, plus 100 ms for the host) still ends
  within 800 ms of the host's 1 s. Otherwise it is sent after the save. Either way the saved scene
  is current and only the picture may lag.
- Excalidraw keeps no export settings in the scene, so `picture-render.js` reads them from the
  picture. An SVG gives its scale (`width` over the `viewBox` width), background (a first `<rect>`
  at 0,0 after `<defs>`) and dark mode (`filter="invert(…)"`). A PNG gives its scale from its width
  and its own scene's bounds plus padding, snapped to 1, 2 or 3, its background from whether its
  top-left pixel is opaque, and dark mode from that pixel against the scene's background colour,
  unless the PNG notes its look: a second `tEXt` chunk, `orca-excalidraw-look`, with
  `{ scale, background, dark }` as JSON, before `IEND`, which this editor writes and Excalidraw
  ignores. `scene.look`, set from the main menu, wins over both. A new file takes the look last
  picked (in `localStorage`, beside the library), else Excalidraw's defaults: 1×, background,
  light.
- `merge` keeps the outside picture and marks the merged scene stale, so it is drawn again. A
  look picked on this canvas since the base wins.

## Tests

`npm test` runs `test/*.test.mjs` with Node's test runner. `test/scene-sync.test.mjs` drives the
document sync against Orca's real frame session through `mockEditorHost` from `orca/testing`,
vendored in `test/orca-testing/` (copy `orca-testing.mjs` and `orca-runtime.mjs` from Orca's
`resources/plugins/declarative/`, or from `orca plugin types`, to update it).
`test/excalidraw-image.test.mjs` covers the image format and the picture sync against
`test/fixtures/`: a rectangle and an ellipse exported by Excalidraw 0.18.1 (`exportToSvg` and
`exportToBlob` with `exportEmbedScene`) as a 2× SVG with a background, a dark transparent SVG, and
PNGs at 2× light, 1× dark and 1× transparent.

## Compatibility

`engines.orca` is 1.4.248, the first release with the document session and `"frame": "isolated"`;
the image editors' `"contentKind": "bytes"` is older. `orca-catalog.json` keeps 2.0.1 listed
beneath the newer releases, so older Orca still installs the version that runs in either frame.
