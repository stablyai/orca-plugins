# Example plugins

Samples to copy from when writing a plugin. They are not in the catalog, so Orca does not list them.
Load one with `orca plugin dev load <dir>`, or scaffold your own with `orca plugin create`.

| Example | Execution | Shows |
| --- | --- | --- |
| [`orca-gleam-syntax`](orca-gleam-syntax) | `data` | A syntax, no code |
| [`hello-tsx`](hello-tsx) | `sandboxed-ui` | A components TSX panel with no build step |
| [`hello-components`](hello-components) | `sandboxed-ui` | The same kind of panel, bundled first |
| [`components-gallery`](components-gallery) | `sandboxed-ui` | Every component in the components catalog |
| [`hello-worker-panel`](hello-worker-panel) | `trusted-worker` | A TSX panel with its own worker, storage atom, settings and events |
| [`hello-orca`](hello-orca) | `trusted-worker` | A panel, a worker command and events |

`test-fixtures/hostile-panel` is deliberately hostile, for testing plugin containment. Don't copy it
or grant it anything.

When copying one, drop any `publisher` field and `orca-` id prefix: both are reserved for Orca's own
plugins. See the
[plugin authoring guide](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md).
