# CAD Viewer

View `.3mf` and `.stl` 3D CAD models directly inside Orca's editor.

## Features

- Renders `.3mf` (including named objects and per-object/per-material colors) and both binary and ASCII `.stl` files offline in Orca's isolated editor frame.
- Smooth damped orbit, pan, and zoom with automatic camera framing on initial load and an XYZ orientation triad in the top-right corner.
- Hover parts to preview their name, and click a part to select it and share its label and bounding-box dimensions (in mm) with Orca's agent prompt bar.
- Live reloads geometry when the file changes on disk while preserving the exact camera position, target, and active part selection.
- Syncs viewport background and ground grid with Orca's light and dark themes.

## Building

```sh
cd build
npm ci --ignore-scripts
npm run build
```

This bundles `build/src/` with `three` and `fflate` into `editor/`, updates `THIRD_PARTY_NOTICES.txt`, and runs unit tests in `build/test/`.
