# User guide

**[Open the image editor](https://mickaelblet.github.io/html_paint/)**

The numbers in the tables match the red markers on the screenshots; the markers are not part of the application. On macOS, use `Cmd` instead of `Ctrl`.

- [Open and create images](#open-and-create-images)
- [Main window](#main-window)
- [Tools](#tools)
- [Colors](#colors)
- [Selections](#selections)
- [Shapes, lines and text](#shapes-lines-and-text)
- [Layers](#layers)
- [Adjustments and effects](#adjustments-and-effects)
- [Image size, crop and rotation](#image-size-crop-and-rotation)
- [Undo and history](#undo-and-history)
- [Copy and paste](#copy-and-paste)
- [Save, share and print](#save-share-and-print)
- [Zoom and move around](#zoom-and-move-around)
- [Use it on a phone](#use-it-on-a-phone)
- [Keyboard shortcuts](#keyboard-shortcuts)

## Open and create images

At start-up, the editor shows a blank 800 × 600 white image. Opening a file replaces it as long as you have not drawn on it.

- **File > Open** (`Ctrl+O`): opens one or more images, each in its own tab. PNG, JPEG, WebP, BMP, GIF (first frame), SVG, AVIF, ICO and OpenRaster (`.ora`) are accepted.
- **File > New** (`Alt+N`): asks for a width, a height and a background (white, transparent or the secondary color). When the clipboard holds an image, its size is suggested.
- **Drag and drop**: drop files anywhere on the window, then choose **Open** (new tabs) or **Add as layers** (in the current image).
- **Paste into New Image** (`Ctrl+Alt+V`): creates an image from the clipboard.

Images are limited to 16384 px per side and 120 megapixels (16 megapixels on iPhone and iPad). Larger images are reduced when opened.

## Main window

![Main window with an image of three layers, with numbered areas](images/overview.png)

| No. | Area | What it does |
| --- | --- | --- |
| 1 | Menu bar | **File**, **Edit**, **View**, **Image**, **Layers**, **Adjustments**, **Effects**, **Help**. Arrow keys move through the menus. |
| 2 | Tabs | One tab per open image. A dot marks unsaved changes; **×** closes the image and offers to save it first. |
| 3 | Quick toolbar | New, Open, Save, Cut, Copy, Paste, Crop to selection, Deselect, Undo, Redo. |
| 4 | Tool options | Settings of the current tool, such as size, hardness, fill pattern or antialiasing. They are remembered. |
| 5 | Toolbox | The [tools](#tools). Hover a button to see its name and key. |
| 6 | Canvas | The image, with rulers and, from 800 % zoom, a pixel grid (both in the **View** menu). The gray area around the image is outside it. |
| 7 | **Colors** | Primary and secondary colors, color wheel and palette. See [Colors](#colors). |
| 8 | **History** | Every step since the image was opened. See [Undo and history](#undo-and-history). |
| 9 | **Layers** | The layers of the image, top layer first. See [Layers](#layers). |
| 10 | **Blend**, **Opacity** | Blend mode and opacity of the active layer. |
| 11 | Layer buttons | Add, delete, duplicate, merge down, move up, move down, import from file, properties. |
| 12 | Status bar | Help for the current tool, selection size, image size and pointer position in pixels. |
| 13 | Zoom | **Fit** to the window, zoom out, zoom slider, zoom in, and the current zoom (click it for 100 %). |

**View > Panels** (`F8`) hides the right-hand panels to leave more room for the image. **View > Dark Theme** switches between the light and dark themes; at first the editor follows the system setting.

## Tools

The left mouse button uses the primary color, the right button the secondary color. Press a tool's key to choose it; when several tools share a key, press it again for the next one. The status bar recalls the modifier keys of each tool.

| Tool | Key | Use |
| --- | --- | --- |
| Rectangle Select, Lasso Select, Ellipse Select, Magic Wand | `S` | [Select](#selections) part of the image. |
| Move Selected Pixels | `M` | Moves, resizes or rotates the selected pixels (or the whole layer without a selection). `Ctrl`+drag leaves a copy behind. **Resampling**: smooth or nearest neighbor. |
| Move Selection | `M` | Moves, resizes or rotates only the selection outline. |
| Zoom | `Z` | Click to zoom in, right-click to zoom out, drag around an area to zoom to it. |
| Pan | `H` | Drag to scroll. With any tool, hold `Space` or the middle button instead. |
| Paint Bucket | `F` | Fills an area of similar color. **Flood mode**: contiguous or global (or hold `Shift`). **Tolerance**, **Sampling** (layer or whole image), **Fill** pattern. |
| Gradient | `G` | Drag to draw, then adjust the end points before applying. Linear, reflected, diamond, radial or conical; **Mode** colors or transparency. |
| Paintbrush | `B` | Size, hardness, fill pattern, antialiasing. `[` and `]` change the size. |
| Eraser | `E` | Erases to transparency. |
| Pencil | `P` | Draws single hard pixels. |
| Color Picker | `K` | Click to pick the primary color, right-click for the secondary. **Area** averages up to 31 × 31 pixels; **After click** can return to the previous tool. |
| Clone Stamp | `L` | `Ctrl`+click to set the source, then paint to copy from it. |
| Recolor | `R` | Paints over one color to replace it with the primary color, keeping the shading. |
| Text | `T` | See [Shapes, lines and text](#shapes-lines-and-text). |
| Line / Curve | `O` | Draws a line, then drag its middle points to bend it. |
| Shape | `O` | Draws one of 22 shapes. |

Every tool and effect is limited to the selection, when there is one. Drawing on a hidden layer is refused.

## Colors

- Click the **primary** (front) or **secondary** (back) swatch to choose which one the wheel and the palette change.
- Click in the wheel for the hue and saturation; open **Sliders** for the brightness, transparency (A), RGB, HSV and hexadecimal values.
- Click a palette color to use it; right-click it to set the other color.
- **Swap colors** (`X`), **Black and white** (`D`), and **+** to add the current color to the palette (the last 10 are kept).

## Selections

![Magic wand selection of the lake, shown with marching ants](images/selection.png)

1. Choose a selection tool: rectangle (**1**), lasso, ellipse, or magic wand (**2**).
2. Drag around the area, or click it with the magic wand.
3. Paint, fill, delete, copy or apply an effect: only the selected area changes.

| No. | Control | What it does |
| --- | --- | --- |
| 1 | Rectangle Select | Drag to select. `Shift`: square. **Constraint**: none, fixed ratio or fixed size. |
| 2 | Magic Wand | Click to select similar colors. `Shift`: in the whole image. |
| 3 | **Mode** | Replace, add (union), subtract, intersect or invert (xor). Without changing the mode: `Ctrl` adds, `Alt` or the right button subtracts. |
| 4 | **Flood mode** | **Contiguous**: only connected pixels. **Global**: every similar pixel. |
| 5 | **Tolerance** | How different a color may be and still be selected. |
| 6 | Selection size | Size and position of the selection, in pixels. |
| 7 | **Deselect** | Removes the selection (`Ctrl+D`, or `Esc`). |

The **Edit** menu also has **Select All** (`Ctrl+A`), **Invert Selection** (`Ctrl+I`), **Erase Selection** (`Delete`), **Fill Selection** with the primary color (`Backspace`) or the secondary color (`Shift+Backspace`). **Image > Crop to Selection** (`Ctrl+Shift+X`) keeps only the selected area.

## Shapes, lines and text

Shapes, lines, gradients, text and pasted or imported images stay editable until you apply them: move them, resize them with the square handles, rotate them with the round handle, and change their options or colors. Then press **Apply** (`Enter`) or **Cancel** (`Esc`). Choosing another tool or command applies them too.

![A speech bubble being drawn, with its handles and the shape options](images/shape.png)

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Shape** | Rectangle, rounded rectangle, ellipse, triangles, diamond, polygons, stars, arrows, chevron, heart, lightning, speech bubble, check mark, cross. |
| 2 | **Draw** | Outline (primary color), filled (secondary color), or filled with outline. |
| 3 | **Size** | Outline width. |
| 4 | **Style** | Solid, dashed, dotted or dash-dot. |
| 5 | **Fill** | Solid color or a pattern drawn with both colors. |
| 6 | **Apply** | Draws the shape into the layer. |
| 7 | **Cancel** | Removes it. |
| 8 | Swap colors | Exchanges the outline and fill colors, even while the shape is being edited. |

`Shift` (or **Keep proportions** on a touch screen) keeps the proportions; the arrow keys move the object by 1 pixel, with `Ctrl` by 10 pixels.

The **Line / Curve** tool has the same size and style options, a **Curve** type (spline or Bézier), and a **Start** and **End** cap: flat, arrow or round. `Shift` snaps the angle to 15° steps.

![Text being typed inside the speech bubble, with the text options](images/text.png)

Click where the text should go and type. `Enter` starts a new line; drag the small square to move the text.

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Font** | Type any font installed on the computer, or pick one from the list. |
| 2 | **Size** | In pixels. |
| 3 | **Bold**, **Italic**, **Underline**, **Strikeout** | Text style. |
| 4 | **Align** | Left, center or right. |
| 5 | **Apply** | Draws the text (`Ctrl+Enter`). |

## Layers

Each image has one or more layers, stacked from the bottom (**Background**) to the top. Tools and effects change the active layer only, highlighted in the **Layers** panel.

![Layer Properties dialog with the Multiply blend mode](images/layers.png)

- Click a layer to make it active; drag it to change the order.
- Click the eye (**5**) to hide or show a layer. Hidden layers are not saved in flattened formats.
- Double-click a layer, or press `F4`, for **Layer Properties**: name (**1**), visible (**2**), blend mode (**3**) and opacity (**4**). Changes show at once; **Cancel** undoes them.
- 21 blend modes: Normal, Multiply, Additive, Color Burn, Color Dodge, Reflect, Glow, Overlay, Difference, Negation, Lighten, Darken, Screen, Xor, Hard Light, Soft Light, Exclusion, Hue, Saturation, Color, Luminosity.

The **Layers** menu also offers:

| Command | Keys | |
| --- | --- | --- |
| Add New Layer | `Alt+Shift+N` | Adds an empty layer above the active one. |
| Delete Layer | `Ctrl+Shift+Delete` | |
| Duplicate Layer | `Ctrl+Shift+D` | |
| Merge Layer Down | `Ctrl+M` | Merges the active layer into the one below. |
| Import from File | | Adds images as new layers. A single image stays editable, to be placed first. |
| Flip Layer Horizontal / Vertical, Rotate Layer 180° | | |
| Rotate / Zoom | | Rotates, scales and pans the layer with a live preview. |
| Move Layer to Top / Up / Down / to Bottom | `Alt+PageUp`, `Alt+PageDown` | |

**Image > Flatten** (`Ctrl+Shift+F`) merges every layer into one.

## Adjustments and effects

![Hue / Saturation dialog applied to the selected lake, with a live preview](images/adjustment.png)

Adjustments and effects change the active layer, or only the selection. Those with settings open a dialog; the image shows the result as you move the sliders.

| No. | Control | What it does |
| --- | --- | --- |
| 1 | Dialog title | Drag it to move the dialog out of the way. |
| 2 | Slider | Changes the value. Double-click the setting's name to reset it. |
| 3 | Value field | Type an exact value. |
| 4 | **OK** | Applies the result. |
| 5 | **Cancel** | Restores the layer. |

**Effects > Repeat Last Effect** (`Ctrl+F`) applies the last one again with the same settings.

| Menu | Content |
| --- | --- |
| **Adjustments** | Auto-Level (`Ctrl+Shift+L`), Black and White (`Ctrl+Shift+G`), Brightness / Contrast, Curves (`Ctrl+Shift+M`), Exposure, Hue / Saturation (`Ctrl+Shift+U`), Invert Colors (`Ctrl+Shift+I`), Invert Alpha, Levels (`Ctrl+L`, with a histogram), Posterize (`Ctrl+Shift+P`), Sepia (`Ctrl+Shift+E`), Shadows / Highlights, Temperature / Tint, Threshold. |
| **Effects > Artistic** | Ink Sketch, Oil Painting, Pencil Sketch. |
| **Effects > Blurs** | Fragment, Gaussian Blur, Median Blur, Motion Blur, Radial Blur, Surface Blur, Unfocus, Zoom Blur. |
| **Effects > Color** | Quantize, with optional dithering. |
| **Effects > Distort** | Bulge, Crystalize, Dents, Frosted Glass, Pixelate, Polar Inversion, Tile Reflection, Twist. |
| **Effects > Noise** | Add Noise, Reduce Noise. |
| **Effects > Object** | Drop Shadow, Object Outline: for layers with transparent areas, such as text or a cut-out. |
| **Effects > Photo** | Glow, Red Eye Removal (select the eyes first), Sharpen, Soften Portrait, Straighten, Vignette. |
| **Effects > Render** | Clouds, Julia Fractal, Mandelbrot Fractal, Turbulence. Clouds and Turbulence use the primary and secondary colors. |
| **Effects > Stylize** | Edge Detect, Emboss, Outline, Relief. |

Effects run in the background so the page stays responsive. Effects with a random pattern have a seed setting to get another variation.

## Image size, crop and rotation

These commands in the **Image** menu change every layer.

| Command | Keys | |
| --- | --- | --- |
| Crop to Selection | `Ctrl+Shift+X` | Keeps the selected area; outside an irregular selection becomes transparent. |
| Resize | `Ctrl+R` | Scales the image, in pixels or percentage, with or without keeping the proportions. **Resampling**: best quality, bilinear or nearest neighbor (for pixel art). |
| Canvas Size | `Ctrl+Shift+R` | Adds or removes space around the image without scaling it. The anchor chooses which side moves. The new area is transparent, or the secondary color on the bottom layer if you tick the option. |
| Flip Horizontal / Vertical | | |
| Rotate 90° Clockwise / Counter-Clockwise, Rotate 180° | `Ctrl+H` / `Ctrl+G`, `Ctrl+J` | |

To rotate by any angle, use **Layers > Rotate / Zoom** or **Effects > Photo > Straighten**.

## Undo and history

- **Undo** (`Ctrl+Z`) and **Redo** (`Ctrl+Y` or `Ctrl+Shift+Z`), in the quick toolbar, the **Edit** menu or the **History** panel.
- Click a step in the **History** panel to go back to it; click a later step to come forward again. Doing something new after going back drops the later steps.
- Undo while a shape, text or pasted image is still being edited cancels it.
- The oldest steps are dropped when the history uses too much memory.

## Copy and paste

| Command | Keys | |
| --- | --- | --- |
| Cut | `Ctrl+X` | Copies the selection of the active layer and erases it. |
| Copy | `Ctrl+C` | Copies the selection (or the whole layer) of the active layer. |
| Copy Merged | `Ctrl+Shift+C` | Copies what you see, all layers together. |
| Paste | `Ctrl+V` | Pastes into the active layer, at the same place when it fits, as an object you can move before applying it. |
| Paste into New Layer | `Ctrl+Shift+V` | |
| Paste into New Image | `Ctrl+Alt+V` | |

The clipboard is shared with other applications: copy a screenshot or a picture elsewhere, then paste it here, and the other way round. When the browser refuses to read the clipboard through the menu, press `Ctrl+V` instead.

## Save, share and print

- **Save** (`Ctrl+S`): in Chrome and Edge, writes back to the file you opened. Otherwise, or for a new image, it works like **Save As**.
- **Save As** (`Ctrl+Shift+S`): file name, format and, for JPEG and WebP, quality. The expected file size is shown before saving. Chrome and Edge let you choose the folder; other browsers download the file.

| Format | Layers | Transparency |
| --- | --- | --- |
| OpenRaster (`.ora`) | kept | kept |
| PNG, WebP | flattened | kept |
| JPEG, BMP | flattened | becomes white |

Save in OpenRaster to continue working later with all the layers; GIMP and Krita open it too. The Reflect, Glow, Negation, Xor and Exclusion blend modes are not part of OpenRaster: other applications show those layers as Normal.

- **File > Share**: sends the image as PNG to another application (messages, photos...), when the browser allows it, mostly on phones.
- **File > Print** (`Ctrl+P`): prints the image alone, fitted to the page.
- **File > Close** (`Alt+W`): closes the current image. Browsers reserve `Ctrl+N` and `Ctrl+W`, hence `Alt`.

There is no automatic backup. The page warns you before closing with unsaved changes.

## Zoom and move around

- `Ctrl`+wheel zooms around the pointer, from 1 % to 6400 %. The wheel scrolls; `Shift`+wheel scrolls sideways.
- `Ctrl++` and `Ctrl+-` zoom in and out, `Ctrl+B` fits the image to the window, `Ctrl+Shift+B` zooms to the selection, `Ctrl+0` shows the actual size.
- Hold `Space` or the middle button and drag to pan, with any tool.
- On a touch screen or touchpad, pinch to zoom and drag with two fingers to pan.

## Use it on a phone

![Phone layout: the image, the Adjustments menu and the Layers panel](images/phone.png)

- Draw with one finger; zoom and scroll with two.
- The ☰ button opens the menus (middle screen).
- **Colors**, **Layers** and **History**, at the bottom, open above the canvas (right screen); tap the image to close them.
- Swipe the tool and option bars sideways to see everything.
- Options replace the modifier keys: selection **Mode**, **Keep proportions**, **15° steps**, and **Set source** for the clone stamp.
- To paint with the secondary color, swap the colors in the **Colors** panel.
- Handles are larger, so they are easy to grab with a finger.

Some phones, iPhones in particular, only preview local HTML files without running them. In that case, use the online version: <https://mickaelblet.github.io/html_paint/>

## Keyboard shortcuts

**Help > Keyboard Shortcuts** (`F1`) lists them all in the application.

| Action | Keys |
| --- | --- |
| Tools | `S` `M` `Z` `H` `F` `G` `B` `E` `P` `K` `L` `R` `T` `O` |
| Swap colors / black and white | `X` / `D` |
| Brush size | `[` / `]` |
| Apply / cancel the current object | `Enter` / `Esc` (`Ctrl+Enter` for text) |
| Move the object by 1 px / 10 px | Arrows / `Ctrl`+arrows |
| New, open, save, save as | `Alt+N`, `Ctrl+O`, `Ctrl+S`, `Ctrl+Shift+S` |
| Close, print | `Alt+W`, `Ctrl+P` |
| Undo, redo | `Ctrl+Z`, `Ctrl+Y` or `Ctrl+Shift+Z` |
| Cut, copy, copy merged | `Ctrl+X`, `Ctrl+C`, `Ctrl+Shift+C` |
| Paste, into new layer, into new image | `Ctrl+V`, `Ctrl+Shift+V`, `Ctrl+Alt+V` |
| Select all, deselect, invert selection | `Ctrl+A`, `Ctrl+D`, `Ctrl+I` |
| Erase selection, fill with primary / secondary | `Delete`, `Backspace` / `Shift+Backspace` |
| Crop to selection, resize, canvas size | `Ctrl+Shift+X`, `Ctrl+R`, `Ctrl+Shift+R` |
| Rotate 90° clockwise / counter-clockwise, 180° | `Ctrl+H` / `Ctrl+G`, `Ctrl+J` |
| Flatten | `Ctrl+Shift+F` |
| Layers: add, delete, duplicate, merge down | `Alt+Shift+N`, `Ctrl+Shift+Delete`, `Ctrl+Shift+D`, `Ctrl+M` |
| Layer up / down, properties | `Alt+PageUp` / `Alt+PageDown`, `F4` |
| Repeat last effect | `Ctrl+F` |
| Zoom in, out, to window, to selection, actual size | `Ctrl++`, `Ctrl+-`, `Ctrl+B`, `Ctrl+Shift+B`, `Ctrl+0` |
| Panels | `F8` |
| Pan | `Space`+drag |
