# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Overview

html_paint: a layered image editor in the browser, modeled on Paint.NET (tools, shortcuts). No dependencies, no network, no package manager, no tests, no linter.

## Commands

- Build: `scripts/build.sh` (Windows: `scripts\build.bat`, PowerShell embedded after a `#PSCODE` marker) — inlines `src/style.css` and `src/js/*.js` into the root `index.html`.
- Release: `.github/workflows/release.yml` runs `scripts/build.sh` on each published GitHub release and attaches `index.html` to it.
- Screenshots for `docs/images/` (needs a built `index.html`): `npm install --prefix /tmp/pw playwright-core`, then `NODE_PATH=/tmp/pw/node_modules CHROME=/path/to/chrome node tools/screenshots.js`. The script drives the app through its globals (`openFiles`, `setTool`, `setOpt`, `runCmd`...): update it when those change.
- Run: open `src/index.html` (during development) or the built `index.html` directly in a browser via `file://`.

## Rules

- Never edit the root `index.html`: it is generated. Edit `src/`, then run the build script and commit both.
- Keep `scripts/build.sh` and `scripts/build.bat` in sync: their output must be byte-identical. `.gitattributes` forces LF for `.sh`, CRLF for `.bat`.
- Scripts are plain classic scripts, not ES modules (browsers refuse modules over `file://`). They share one global scope and load in the order of `src/index.html`: `core` → `effects` → `view` → `tools` → `io` → `ui` → `main`. A new file must be added there as `<script src="js/...">`; the build scripts only inline tags matching exactly `<script src="..."></script>` and `<link rel="stylesheet" href="...">`.
- `effectsLib()` in `src/js/effects.js` is serialized with `toString()` and run inside a Web Worker: it must not reference anything defined outside it. Effect signature: `(src: Uint8ClampedArray RGBA, w, h, params, env) => Uint8ClampedArray`, `env = { b: selection bounds, primary, secondary }`. UI metadata for effects lives in `EFFECTS` (outside the worker).
- Keep README features/formats/shortcuts tables and `docs/user-guide.md` in sync with user-visible changes; regenerate the screenshots when the UI changes.
- Add user-visible changes to the `[Unreleased]` section of `CHANGELOG.md`.

## Architecture

- `src/js/core.js`: helpers (`$`, `el` DOM builder, canvas utils), `Doc` class, `app` global state, `store` (localStorage, `html_paint.` prefix).
- Document model: each `Doc` holds `layers` (each an offscreen canvas + visible/opacity/blend), `sel` (mask canvas), and `hist`.
- Canvases are copy-on-write: history snapshots share layer canvases. Before drawing on a layer, call `doc.edit(i)` to get a fresh clone; never draw on a canvas obtained directly from `doc.layers[i].canvas`.
- After a change: `doc.touch(rect)` marks the dirty region (triggers `requestRender()` / recompositing), then `doc.commit(label)` records an undo step. `doc.revert()` drops uncommitted changes (used for live previews). History is trimmed by memory (`HISTORY_BYTES`).
- `view.js`: rendering, zoom/pan, rulers, pointer input (mouse + touch). `tools.js`: tool implementations driven by the view's pointer events. `io.js`: file open/save (OpenRaster `.ora` keeps layers), clipboard, drag and drop. `ui.js`: controls, dialogs, panels. `main.js`: commands, menus, keyboard shortcuts, startup.
- Phone layout is CSS in `src/style.css` plus touch handling in `view.js`.
