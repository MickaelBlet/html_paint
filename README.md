# html_paint

A layered image editor that runs in your browser as a local web page, with the tools and shortcuts of [Paint.NET](https://www.getpaint.net/) as its model.

No installation, no dependency, no network access: your images never leave your computer.

![Main window with a layered image](docs/images/overview.png)

**[Read the user guide](docs/user-guide.md)** for every feature, step by step, with screenshots.

## Getting started

Use it online: **https://mickaelblet.github.io/html_paint/**

Or download [`index.html`](index.html) (on GitHub, use the **Download raw file** button) and open it in a recent browser. This single file contains the whole application (styles and scripts), so there is nothing to install and it works offline: you can move it, rename it or share it.

## Features

- **Layers**: add, delete, duplicate, reorder by drag and drop, merge, flatten, opacity, visibility and 21 blend modes.
- **Import**: open images in tabs, or add them as layers from the menu, by drag and drop or by pasting. An imported image can be moved, resized and rotated before you apply it.
- **Clipboard**: cut, copy, copy merged, paste, paste into a new layer or a new image. Works with other applications too.
- **Selections**: rectangle, ellipse, lasso and magic wand, with add, subtract, intersect and invert modes. Every tool and effect respects the selection.
- **Drawing**: paintbrush (size, hardness, patterns), eraser, pencil, paint bucket, gradients, clone stamp, recolor, color picker.
- **Objects**: text, lines and curves with arrows and dashes, 22 shapes. They stay editable until you apply them.
- **Image**: crop, resize, canvas size, flip, rotate.
- **Adjustments**: 14, including curves, levels, hue / saturation and exposure.
- **Effects**: 38 artistic, blur, distortion, noise, photo, render and stylize effects, with a live preview.
- **History**: undo, redo, or jump to any step.
- **Phones and tablets**: dedicated layout, two-finger zoom and pan, large handles, sharing.
- **View**: zoom from 1% to 6400%, rulers, pixel grid, dark and light themes.

| Selections and adjustments | Editable shapes and text |
| --- | --- |
| [![Hue / Saturation applied to a selection](docs/images/adjustment.png)](docs/user-guide.md#adjustments-and-effects) | [![Text in a speech bubble](docs/images/text.png)](docs/user-guide.md#shapes-lines-and-text) |

The numbered markers in the screenshots are explained in the guide.

## File formats

| Format | Open | Save | Notes |
| --- | --- | --- | --- |
| OpenRaster (`.ora`) | yes | yes | Keeps layers. Also supported by GIMP and Krita. |
| PNG, WebP | yes | yes | Layers are flattened. |
| JPEG, BMP | yes | yes | Layers are flattened, transparency becomes white. |
| GIF, SVG, AVIF, ICO | yes | no | Whatever your browser can display. GIF: first frame only. |

Paint.NET `.pdn` files are not supported. The Reflect, Glow, Negation, Xor and Exclusion blend modes are not part of OpenRaster: other applications show those layers as Normal.

## Main shortcuts

Press `F1` in the application for the full list. On macOS, use `Cmd` instead of `Ctrl`.

| Action | Keys |
| --- | --- |
| Selection tools (press again for the next one) | `S` |
| Move pixels / move selection | `M` |
| Brush, eraser, pencil, bucket, gradient | `B` `E` `P` `F` `G` |
| Picker, clone, recolor, text, line / shape | `K` `L` `R` `T` `O` |
| Swap colors / black and white | `X` / `D` |
| Brush size | `[` `]` |
| Apply / cancel the current object | `Enter` / `Esc` |
| Paste / into new layer / into new image | `Ctrl+V` / `Ctrl+Shift+V` / `Ctrl+Alt+V` |
| Zoom / pan | `Ctrl+Wheel` / `Space+Drag` |

The left mouse button paints with the primary color, the right button with the secondary color.

## On a phone

- Draw with one finger, zoom and scroll with two.
- The ☰ button opens the menus. **Colors**, **Layers** and **History** open above the canvas; tap the image to close them.
- Swipe the tool and option bars sideways to see everything. Options replace the keys: selection mode, **Keep proportions**, **15° steps**, and **Set source** for the clone stamp.
- To paint with the other color, swap the colors in the **Colors** panel.
- **File > Share** sends the image to another application, when the browser allows it.
- Some phones, iPhones in particular, only preview local HTML files without running them. In that case, use the online version: https://mickaelblet.github.io/html_paint/

## Good to know

- Browsers reserve `Ctrl+N` and `Ctrl+W`: use `Alt+N` and `Alt+W`.
- In Chrome and Edge, **Save** can write back to the opened file. Other browsers download a new file.
- There is no automatic backup. The page warns you before closing with unsaved changes.
- Images are limited to 16384 px per side and 120 megapixels (16 megapixels on iPhone and iPad). Larger images are reduced when opened.

## Development

The sources are in `src/`. `index.html` at the root is generated, so do not edit it directly. After a change, rebuild it (no dependencies):

```sh
scripts/build.sh      # Linux, macOS
scripts\build.bat     # Windows
```

`src/index.html` also works directly while developing.

To regenerate the screenshots of the guide from the built `index.html` (needs Node.js and Chrome or Chromium):

```sh
npm install --prefix /tmp/pw playwright-core
NODE_PATH=/tmp/pw/node_modules CHROME=/path/to/chrome node tools/screenshots.js
```

| File | Role |
| --- | --- |
| `src/index.html` | Page structure |
| `src/style.css` | Styles, including the phone layout |
| `src/js/core.js` | Documents, layers, history, selections, blending |
| `src/js/effects.js` | Adjustments and effects, run in a Web Worker |
| `src/js/view.js` | Rendering, zoom, rulers, pointer input |
| `src/js/tools.js` | Tools |
| `src/js/io.js` | Files, OpenRaster, clipboard, drag and drop |
| `src/js/ui.js` | Controls, dialogs, panels |
| `src/js/main.js` | Commands, menus, shortcuts, startup |
| `scripts/` | Build scripts that inline everything into `index.html` |
| `docs/` | User guide and screenshots |
| `tools/screenshots.js` | Regenerates the screenshots in `docs/images/` |

The scripts are plain (not ES modules) because browsers refuse to load modules from `file://`.

## License

[MIT](LICENSE)
