# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.1] - 2026-12-30

### Added

- Layered image editor modeled on Paint.NET: layers with 21 blend modes, selections, drawing tools, editable text, lines and shapes, image operations, 14 adjustments, 38 effects with live preview, history, rulers, pixel grid, dark and light themes.
- File open and save: OpenRaster (`.ora`, keeps layers), PNG, WebP, JPEG, BMP; open only: GIF, SVG, AVIF, ICO.
- Clipboard, drag and drop, image import as layers.
- Single-file `index.html` build, usable offline via `file://`.
- Phone and tablet layout: two-finger zoom and pan, large handles, sharing.
- Online version link in the README.
- User guide with screenshots (`docs/user-guide.md`).
- Build scripts `scripts/build.sh` and `scripts/build.bat`, replacing `build.py`.
- `index.html` attached to each GitHub release by a workflow.

[Unreleased]: https://github.com/MickaelBlet/html_paint/compare/v0.0.1...HEAD
[0.0.1]: https://github.com/MickaelBlet/html_paint/releases/tag/v0.0.1
