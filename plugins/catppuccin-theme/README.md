# Catppuccin for Orca

Soothing pastel themes for Orca, from [Catppuccin](https://github.com/catppuccin/catppuccin), covering all four official flavors: **Mocha**, **Macchiato** and **Frappé** for dark mode, and **Latte** for light mode. Each flavor includes an app theme covering the interface and code colors. Macchiato and Frappé also include matching terminal themes; for Mocha and Latte, use the Catppuccin terminal themes built into Orca.

![Catppuccin Mocha: a TypeScript file in the editor and a terminal with git history and the 16 terminal colors](../../assets/orca-catppuccin-theme/mocha.png)

![Catppuccin Latte: the same project in light mode](../../assets/orca-catppuccin-theme/latte.png)

## Use it

After installing it from **Settings → Plugins**:

1. In **Settings → Appearance**, choose **Catppuccin Mocha**, **Catppuccin Macchiato** or **Catppuccin Frappé** as the dark theme, and **Catppuccin Latte** as the light theme.
2. In **Settings → Terminal**, choose **Catppuccin Macchiato** or **Catppuccin Frappé** from this plugin, or Orca's built-in **Catppuccin Mocha** and **Catppuccin Latte** terminal themes.

## What's included

| Theme | Kind | Based on |
| --- | --- | --- |
| Catppuccin Mocha | App theme (dark) | Catppuccin Mocha |
| Catppuccin Macchiato | App theme (dark) and terminal theme | Catppuccin Macchiato |
| Catppuccin Frappé | App theme (dark) and terminal theme | Catppuccin Frappé |
| Catppuccin Latte | App theme (light) | Catppuccin Latte |

Interface colors follow Catppuccin's style guide: base for the editor, mantle for sidebars, crust for the deepest panels, and mauve for the accent. Code uses Catppuccin's syntax colors: mauve keywords, green strings, peach numbers, yellow types and overlay comments in italics.

## Differences from Catppuccin

- **Latte code colors are slightly darker.** Orca drops code colors that don't reach 3:1 contrast with the editor background, and a few of Latte's colors (sky, green, yellow, peach, pink, rosewater) fall just short on its light base. Their code colors are darkened only as far as needed, keeping the hue. Mocha, Macchiato and Frappé need no syntax color changes.
- **Macchiato and Frappé muted text uses `subtext1`.** Using Catppuccin's `subtext1` for `--muted-foreground` keeps secondary text at or above Orca's 4.5:1 contrast threshold on muted and badge surfaces without altering any palette colors.
- **Function names use the text color in TypeScript and JavaScript.** Orca's editor marks function names the same as other identifiers in those languages, so no theme can color them separately yet.

## Rebuilding

The app and terminal theme files are derived from Catppuccin's official `palette.json` (`colors` and `ansiColors`) following [`catppuccin-build.py`](https://github.com/brennanb2025/orca-plugins/blob/main/tools/catppuccin-build.py) and checked against Orca's validator and contrast rules.

## License

An unofficial Orca port of [Catppuccin](https://github.com/catppuccin/catppuccin). MIT. Colors © Catppuccin. See [LICENSE](LICENSE).
