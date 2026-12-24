'use strict';
/* Core: helpers, documents, layers, history, selections and compositing. */

const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/** Tiny DOM builder. `on*` attributes become listeners, unknown ones attributes. */
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v;
    else if (k in n && k !== 'list' && k !== 'draggable') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter(k => k != null));
  return n;
}

/* ---------- canvases ---------- */

/* Phone layout; keep in sync with src/style.css */
const phone = matchMedia('(max-width: 720px), (max-height: 500px) and (pointer: coarse)');
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const MAX_DIM = 16384, MAX_AREA = IOS ? 16777216 : 120e6; // iOS silently blanks larger canvases

function validSize(w, h) {
  return Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && w <= MAX_DIM && h <= MAX_DIM && w * h <= MAX_AREA;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  c.g = c.getContext('2d', { willReadFrequently: true });
  return c;
}

/** New w*h canvas filled by draw(ctx). */
function drawnCanvas(w, h, draw) {
  const c = makeCanvas(w, h);
  draw(c.g);
  return c;
}

const cloneCanvas = c => drawnCanvas(c.width, c.height, g => g.drawImage(c, 0, 0));
const cropCanvas = (c, b) => drawnCanvas(b.w, b.h, g => g.drawImage(c, -b.x, -b.y));
const pixelsOf = c => c.g.getImageData(0, 0, c.width, c.height);

function intersect(a, b) {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
}
function union(a, b) {
  if (!a) return b;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/* ---------- colors ---------- */

const css = (c, a = c.a) => `rgba(${c.r},${c.g},${c.b},${a / 255})`;
const toHex = c => [c.r, c.g, c.b].concat(c.a < 255 ? c.a : []).map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();

function fromHex(s) {
  s = s.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, '$&$&');
  if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return null;
  const n = i => parseInt(s.substr(i, 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: s.length === 8 ? n(6) : 255 };
}
function rgb2hsv({ r, g, b }) {
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: mx ? d / mx * 100 : 0, v: mx / 2.55 };
}
function hsv2rgb(h, s, v) {
  s /= 100; v *= 2.55;
  const f = n => { const k = (n + h / 60) % 6; return Math.round(v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); };
  return { r: f(5), g: f(3), b: f(1) };
}

/* ---------- selections ----------
 * A selection is immutable: { mask, bounds, path }. `mask` is a document-sized
 * canvas whose alpha channel is the coverage. null means "nothing selected". */

function makeSel(mask) {
  const w = mask.width, h = mask.height;
  const px = new Uint32Array(pixelsOf(mask).data.buffer);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let a = 0;
    while (a < w && !(px[row + a] >>> 24)) a++;
    if (a === w) continue;
    let b = w - 1;
    while (!(px[row + b] >>> 24)) b--;
    if (a < x0) x0 = a;
    if (b > x1) x1 = b;
    if (y < y0) y0 = y;
    y1 = y;
  }
  if (x1 < 0) return null;
  const bounds = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  return { mask, bounds, path: tracePath(px, w, bounds) };
}

/** Follow the outline of a mask (alpha >= 50%) as closed loops. */
function tracePath(px, w, b) {
  const W = b.w + 1, out = new Uint8Array(W * (b.h + 1)); // outgoing edges per vertex: E=1 S=2 W=4 N=8
  const on = (x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h && (px[(y + b.y) * w + x + b.x] >>> 24) > 127;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (!on(x, y)) continue;
    const i = y * W + x;
    if (!on(x, y - 1)) out[i] |= 1;
    if (!on(x + 1, y)) out[i + 1] |= 2;
    if (!on(x, y + 1)) out[i + W + 1] |= 4;
    if (!on(x - 1, y)) out[i + W] |= 8;
  }
  const step = [1, W, -1, -W], path = new Path2D();
  for (let s = 0; s < out.length; s++) while (out[s]) {
    let i = s, d = 31 - Math.clz32(out[s] & -out[s]);
    path.moveTo(b.x + i % W, b.y + (i / W | 0));
    for (;;) {
      out[i] &= ~(1 << d);
      i += step[d];
      const nd = [(d + 1) & 3, d, (d + 3) & 3].find(k => out[i] & (1 << k));
      if (nd !== d) path.lineTo(b.x + i % W, b.y + (i / W | 0));
      if (nd === undefined) break;
      d = nd;
    }
    path.closePath();
  }
  return path;
}

const SEL_OPS = { replace: 'copy', add: 'source-over', subtract: 'destination-out', intersect: 'destination-in', invert: 'xor' };

function combineSel(doc, mask, mode) {
  if (mode === 'replace' || (!doc.sel && (mode === 'add' || mode === 'invert'))) return makeSel(mask);
  if (!doc.sel) return null;
  const m = cloneCanvas(doc.sel.mask);
  m.g.globalCompositeOperation = SEL_OPS[mode];
  m.g.drawImage(mask, 0, 0);
  m.g.globalCompositeOperation = 'source-over';
  return makeSel(m);
}

/** Turn a 0/1 byte map into a mask canvas. */
function maskFromBytes(bytes, w, h) {
  const img = new ImageData(w, h), px = new Uint32Array(img.data.buffer);
  for (let i = 0; i < px.length; i++) if (bytes[i]) px[i] = 0xff000000;
  return drawnCanvas(w, h, g => g.putImageData(img, 0, 0));
}

function hardenMask(c) {
  const img = pixelsOf(c), d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 127 ? 255 : 0;
  c.g.putImageData(img, 0, 0);
  return c;
}

/* ---------- blending ---------- */

const BLEND_MODES = {
  'source-over': 'Normal', multiply: 'Multiply', lighter: 'Additive', 'color-burn': 'Color Burn', 'color-dodge': 'Color Dodge',
  reflect: 'Reflect', glow: 'Glow', overlay: 'Overlay', difference: 'Difference', negation: 'Negation', lighten: 'Lighten',
  darken: 'Darken', screen: 'Screen', xor: 'Xor', 'hard-light': 'Hard Light', 'soft-light': 'Soft Light', exclusion: 'Exclusion',
  hue: 'Hue', saturation: 'Saturation', color: 'Color', luminosity: 'Luminosity',
};
/* Modes the canvas API does not provide: f(backdrop, source). */
const CUSTOM_BLENDS = {
  reflect: (b, s) => s === 255 ? 255 : Math.min(255, b * b / (255 - s)),
  glow: (b, s) => b === 255 ? 255 : Math.min(255, s * s / (255 - b)),
  negation: (b, s) => 255 - Math.abs(255 - b - s),
  xor: (b, s) => b ^ s,
};

function drawLayer(g, layer, r) {
  const f = CUSTOM_BLENDS[layer.blend];
  if (!f) {
    g.globalAlpha = layer.opacity;
    g.globalCompositeOperation = layer.blend;
    g.drawImage(layer.canvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    return;
  }
  const dst = g.getImageData(r.x, r.y, r.w, r.h), D = dst.data;
  const S = layer.canvas.g.getImageData(r.x, r.y, r.w, r.h).data;
  for (let i = 0; i < D.length; i += 4) {
    const as = S[i + 3] / 255 * layer.opacity;
    if (!as) continue;
    const ab = D[i + 3] / 255, ao = as + ab - as * ab;
    for (let k = i; k < i + 3; k++)
      D[k] = (S[k] * as * (1 - ab) + D[k] * ab * (1 - as) + as * ab * f(D[k], S[k])) / ao;
    D[i + 3] = ao * 255;
  }
  g.putImageData(dst, r.x, r.y);
}

function composite(layers, target, r) {
  target.g.clearRect(r.x, r.y, r.w, r.h);
  for (const l of layers) if (l.visible && l.opacity > 0) drawLayer(target.g, l, r);
}

/* ---------- documents ----------
 * History entries keep shallow snapshots of the document. Layer canvases held by
 * a snapshot are never modified: edit() swaps in a copy before any change. */

const HISTORY_BYTES = (IOS || phone.matches ? 192 : 768) * 1024 * 1024;
let nextId = 1;

class Doc {
  constructor(name, w, h) {
    Object.assign(this, { id: nextId++, name, w, h, layers: [], active: 0, sel: null, hist: [], hidx: -1, saved: null, file: null,
      zoom: 1, ox: 0, oy: 0, fitted: false, comp: makeCanvas(w, h), dirtyRect: null, pristine: false });
  }

  get layer() { return this.layers[this.active]; }
  get rect() { return { x: 0, y: 0, w: this.w, h: this.h }; }
  get modified() { return this.hist[this.hidx] !== this.saved; }

  newLayer(name, canvas = makeCanvas(this.w, this.h)) {
    return { id: nextId++, name, canvas, visible: true, opacity: 1, blend: 'source-over' };
  }
  addLayer(name, canvas) {
    const at = this.layers.length ? this.active + 1 : 0;
    this.layers.splice(at, 0, this.newLayer(name, canvas));
    this.active = at;
    this.touch();
    return this.layer;
  }

  /** Make layer i writable and return its canvas. */
  edit(i = this.active) {
    return this.layers[i].canvas = cloneCanvas(this.layers[i].canvas);
  }

  /** Mark a region (or everything) as needing a redraw. */
  touch(r = this.rect) {
    r = intersect({ x: Math.floor(r.x), y: Math.floor(r.y), w: Math.ceil(r.w) + 1, h: Math.ceil(r.h) + 1 }, this.rect);
    if (r.w > 0 && r.h > 0) this.dirtyRect = union(this.dirtyRect, r);
    requestRender();
  }

  recomposite() {
    if (this.comp.width !== this.w || this.comp.height !== this.h) {
      this.comp = makeCanvas(this.w, this.h);
      this.dirtyRect = this.rect;
    }
    if (this.dirtyRect) composite(this.layers, this.comp, intersect(this.dirtyRect, this.rect));
    this.dirtyRect = null;
    return this.comp;
  }

  snapshot() {
    const { w, h, active, sel } = this;
    return { w, h, active, sel, layers: this.layers.map(l => ({ ...l })) };
  }
  commit(label) {
    this.hist.length = this.hidx + 1;
    this.hist.push({ label, state: this.snapshot() });
    this.trimHistory();
    this.hidx = this.hist.length - 1;
    this.pristine = false;
    this.touch();
    docChanged();
  }
  trimHistory() {
    const seen = new Set();
    let bytes = 0;
    for (let i = this.hist.length - 1; i >= 0; i--) {
      const s = this.hist[i].state;
      for (const c of [...s.layers.map(l => l.canvas), s.sel && s.sel.mask]) if (c && !seen.has(c)) {
        seen.add(c);
        bytes += c.width * c.height * 4;
      }
      if (bytes > HISTORY_BYTES && i < this.hist.length - 2) { this.hist.splice(0, i + 1); return; }
    }
  }
  goto(i) {
    if (i < 0 || i >= this.hist.length) return;
    const s = this.hist[this.hidx = i].state;
    Object.assign(this, { w: s.w, h: s.h, active: s.active, sel: s.sel, layers: s.layers.map(l => ({ ...l })) });
    this.touch();
    docChanged();
  }
  /** Drop every uncommitted change. */
  revert() { this.goto(this.hidx); }

  setActive(i) {
    this.active = i;
    this.hist[this.hidx].state.active = i; // changing layer is not an undoable step
    docChanged();
  }

  /** Replace every canvas (layers and selection) through map(canvas). */
  remap(w, h, map) {
    for (const l of this.layers) l.canvas = map(l.canvas);
    if (this.sel) this.sel = makeSel(map(this.sel.mask));
    this.w = w; this.h = h;
    this.touch();
  }
  resizeCanvas(w, h, ox, oy, fill) {
    const first = this.layers[0].canvas;
    this.remap(w, h, c => drawnCanvas(w, h, g => {
      if (fill && c === first) { g.fillStyle = fill; g.fillRect(0, 0, w, h); g.clearRect(ox, oy, c.width, c.height); }
      g.drawImage(c, ox, oy);
    }));
  }
}

/* ---------- application state ---------- */

const app = {
  docs: [], doc: null, tool: null, prevTool: null,
  primary: { r: 0, g: 0, b: 0, a: 255 }, secondary: { r: 255, g: 255, b: 255, a: 255 },
  clip: null, // { canvas, x, y }
  view: { grid: true, rulers: true, panels: true },
  opts: {
    size: 8, hardness: 100, aa: true, tolerance: 25, contiguous: true, sampleAll: false, selMode: 'replace',
    selShape: 'normal', selW: 4, selH: 3, fill: 'solid', resample: 'smooth', gradient: 'linear', gradMode: 'color',
    shape: 'rect', shapeDraw: 'outline', dash: 'solid', capStart: 'none', capEnd: 'none', curve: 'spline', constrain: false,
    pickSize: 1, pickThen: 'stay', font: 'Arial', fontSize: 36, bold: false, italic: false, underline: false, strike: false, align: 'left',
  },
};

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('html_paint.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('html_paint.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
