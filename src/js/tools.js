'use strict';
/* Tools. A tool may implement: down, move, up, hover, overlay(ctx, px),
 * cursorAt(ev), and for editable objects: pending, finish, cancel, refresh, nudge. */

const TOOLS = {};

function setTool(id) {
  if (app.tool === TOOLS[id]) return;
  finishTool();
  app.prevTool = app.tool;
  app.tool = TOOLS[id];
  toolChanged();
  requestRender();
}
/** Bake whatever object is being edited (text, shape, floating pixels...). */
function finishTool() {
  if (app.tool?.pending) app.tool.finish();
  view.antsMatrix = view.preview = null;
  refreshPending();
}
function cancelTool() {
  if (!app.tool?.pending) return false;
  app.tool.cancel();
  view.antsMatrix = view.preview = null;
  refreshPending();
  return true;
}
/** Drawing on a hidden layer would look like a bug: refuse it. */
function canPaint() {
  if (app.doc.layer.visible) return true;
  toast('The active layer is hidden. Show it to paint on it.');
  return false;
}

/** The "keep proportions / 15 degree steps" option stands in for Shift on touch screens. */
const constrained = () => app.opts.constrain && TOOL_OPTIONS[toolId()].some(o => o.constrain) && (phone.matches || view.touch);

const colorFor = right => right ? app.secondary : app.primary;
const otherColor = right => right ? app.primary : app.secondary;

/* ---------- fills ---------- */

const FILLS = {
  solid: 'Solid', horizontal: 'Horizontal', vertical: 'Vertical', forward: 'Forward diagonal', backward: 'Backward diagonal',
  cross: 'Cross', diagcross: 'Diagonal cross', dots: 'Dots', checker: 'Checkerboard', bricks: 'Bricks',
};
/** Fill style for hatch patterns: `a` draws the motif over `b`. */
function fillStyle(g, a, b) {
  const kind = app.opts.fill;
  if (kind === 'solid') return css(a);
  return g.createPattern(drawnCanvas(8, 8, c => {
    c.fillStyle = css(b); c.fillRect(0, 0, 8, 8);
    const on = {
      horizontal: (x, y) => y === 0, vertical: x => x === 0, cross: (x, y) => !x || !y,
      forward: (x, y) => x + y === 7, backward: (x, y) => x === y, diagcross: (x, y) => x === y || x + y === 7,
      dots: (x, y) => !(x % 4) && !(y % 4), checker: (x, y) => (x < 4) !== (y < 4), bricks: (x, y) => y % 4 === 3 || x === (y < 4 ? 0 : 4),
    }[kind];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (on(x, y)) { c.clearRect(x, y, 1, 1); c.fillStyle = css(a); c.fillRect(x, y, 1, 1); }
  }), 'repeat');
}

/** Draw onto a copy of `base`, clipped by the selection. */
function paintClipped(doc, target, base, draw, op = 'source-over') {
  const t = scratch(doc);
  draw(t.g);
  if (doc.sel) { t.g.globalCompositeOperation = 'destination-in'; t.g.drawImage(doc.sel.mask, 0, 0); t.g.globalCompositeOperation = 'source-over'; }
  target.g.clearRect(0, 0, doc.w, doc.h);
  target.g.drawImage(base, 0, 0);
  target.g.globalCompositeOperation = op;
  target.g.drawImage(t, 0, 0);
  target.g.globalCompositeOperation = 'source-over';
  doc.touch();
}
let scratchCanvas = null;
function scratch(doc) {
  if (!scratchCanvas || scratchCanvas.width !== doc.w || scratchCanvas.height !== doc.h) scratchCanvas = makeCanvas(doc.w, doc.h);
  scratchCanvas.g.clearRect(0, 0, doc.w, doc.h);
  return scratchCanvas;
}

/* ---------- strokes: brush, eraser, pencil, clone, recolor ---------- */

/** A stroke accumulates coverage in a mask, then colors it through paint(ctx, rect). */
class Stroke {
  constructor({ size, hardness = 100, aa = true, op = 'source-over', paint }) {
    const d = app.doc;
    Object.assign(this, { doc: d, size, aa, hard: hardness >= 100 && aa, op, paint, base: d.layer.canvas, target: d.edit(), mask: makeCanvas(d.w, d.h), last: null, next: 0 });
    if (!this.hard) this.dab = this.makeDab(size, aa ? hardness / 100 : 1, aa);
    this.spacing = aa ? Math.max(1, size * .08) : 1;
  }
  makeDab(size, hardness, aa) {
    if (!aa) {
      const n = Math.max(1, Math.round(size)), c = makeCanvas(n, n), r = n / 2;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + .5 - r) ** 2 + (y + .5 - r) ** 2 <= r * r + .25) c.g.fillRect(x, y, 1, 1);
      return c;
    }
    const n = Math.ceil(size) + 2, c = makeCanvas(n, n), G = c.g.createRadialGradient(n / 2, n / 2, size / 2 * hardness, n / 2, n / 2, size / 2 + .5);
    for (let i = 0; i <= 8; i++) G.addColorStop(i / 8, `rgba(0,0,0,${(.5 + .5 * Math.cos(i / 8 * Math.PI)) * (.25 + .75 * hardness)})`);
    c.g.fillStyle = G; c.g.fillRect(0, 0, n, n);
    return c;
  }
  to(x, y, pressure = 1) {
    const p = this.last || { x, y }, g = this.mask.g, size = this.size * pressure, m = size / 2 + 2;
    if (this.hard) {
      g.lineCap = 'round'; g.lineWidth = size; g.beginPath();
      if (p.x === x && p.y === y) { g.arc(x, y, size / 2, 0, 7); g.fill(); } else { g.moveTo(p.x, p.y); g.lineTo(x, y); g.stroke(); }
    } else {
      const len = Math.hypot(x - p.x, y - p.y), n = this.dab.width;
      if (!this.last) this.next = 0; // distance left before the next dab
      let t = this.next;
      for (; t <= len; t += this.spacing) {
        const k = len ? t / len : 0, X = p.x + (x - p.x) * k, Y = p.y + (y - p.y) * k;
        if (!this.aa) g.drawImage(this.dab, Math.round(X - n / 2), Math.round(Y - n / 2));
        else g.drawImage(this.dab, X - n * pressure / 2, Y - n * pressure / 2, n * pressure, n * pressure);
      }
      this.next = t - len;
    }
    this.last = { x, y };
    this.dirty = union(this.dirty, { x: Math.min(p.x, x) - m, y: Math.min(p.y, y) - m, w: Math.abs(x - p.x) + 2 * m, h: Math.abs(y - p.y) + 2 * m });
    requestRender();
  }
  /** Composing is the costly part: done once per frame, however many points came in. */
  flush() {
    if (this.dirty) this.compose(this.dirty);
    this.dirty = null;
  }
  compose(r) {
    const d = this.doc, x = Math.floor(r.x), y = Math.floor(r.y);
    r = intersect({ x, y, w: Math.ceil(r.x + r.w) - x, h: Math.ceil(r.y + r.h) - y }, d.rect);
    if (r.w <= 0 || r.h <= 0) return;
    const c = strokeScratch(d), t = c.g, copy = (g, img) => g.drawImage(img, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    t.save();
    t.beginPath(); t.rect(r.x, r.y, r.w, r.h); t.clip();
    t.clearRect(r.x, r.y, r.w, r.h);
    copy(t, this.mask);
    if (d.sel) { t.globalCompositeOperation = 'destination-in'; copy(t, d.sel.mask); }
    if (this.paint) { t.globalCompositeOperation = 'source-in'; this.paint(t, r); }
    t.restore();
    const g = this.target.g;
    g.clearRect(r.x, r.y, r.w, r.h);
    copy(g, this.base);
    g.globalCompositeOperation = this.op;
    copy(g, c);
    g.globalCompositeOperation = 'source-over';
    d.touch(r);
  }
}
let strokeCanvas = null;
function strokeScratch(d) {
  if (!strokeCanvas || strokeCanvas.width !== d.w || strokeCanvas.height !== d.h) strokeCanvas = makeCanvas(d.w, d.h);
  return strokeCanvas;
}

/** Build a freehand tool from a function returning Stroke options (or null to refuse). */
function strokeTool(name, label, options, extra = {}) {
  return {
    label, stroke: null, coalesced: true, cursor: 'crosshair',
    down(e) {
      if (this.before?.(e) === false || !canPaint()) return;
      this.stroke = new Stroke(options(e));
      this.move(e);
    },
    move(e) { this.stroke?.to(e.x, e.y, e.pressure); },
    up() { if (this.stroke) { this.stroke.flush(); this.stroke = null; app.doc.commit(name); } },
    abort() { if (this.stroke) { this.stroke = null; app.doc.revert(); } },
    overlay(g, px) {
      const h = view.hover;
      if (!h) return;
      circle(g, h.x, h.y, app.opts.size / 2, px);
      this.extraOverlay?.(g, px, h);
    },
    ...extra,
  };
}
function circle(g, x, y, r, px) {
  if (r / px < 2) return;
  for (const [c, o] of [['rgba(0,0,0,.8)', 0], ['rgba(255,255,255,.9)', px]]) {
    g.beginPath(); g.arc(x, y, Math.max(0, r - o), 0, 7); g.strokeStyle = c; g.lineWidth = px; g.stroke();
  }
}

const brushOpts = () => ({ size: app.opts.size, hardness: app.opts.hardness, aa: app.opts.aa });

TOOLS.brush = strokeTool('Paintbrush', 'Paintbrush', e => ({
  ...brushOpts(),
  paint: (g, r) => { g.fillStyle = fillStyle(g, colorFor(e.right), otherColor(e.right)); g.fillRect(r.x, r.y, r.w, r.h); },
}));
TOOLS.eraser = strokeTool('Eraser', 'Eraser', () => ({ ...brushOpts(), op: 'destination-out' }));

TOOLS.pencil = strokeTool('Pencil', 'Pencil', e => ({
  size: 1, aa: false, paint: (g, r) => { g.fillStyle = css(colorFor(e.right)); g.fillRect(r.x, r.y, r.w, r.h); },
}), {
  move(e) { this.stroke?.to(e.px + .5, e.py + .5); },
  overlay(g, px) { const h = view.hover; if (h && px < .25) { g.strokeStyle = '#000'; g.lineWidth = px; g.strokeRect(h.px, h.py, 1, 1); } },
});

TOOLS.clone = strokeTool('Clone Stamp', 'Clone Stamp', () => {
  const t = TOOLS.clone, d = app.doc, src = d.layers.find(l => l.id === t.src.layer).canvas;
  return { ...brushOpts(), paint: g => g.drawImage(src, t.off.x, t.off.y) };
}, {
  src: null, off: null,
  before(e) {
    const d = app.doc;
    if (e.ctrl || this.arm) { this.arm = false; this.src = { x: e.px, y: e.py, layer: d.layer.id, doc: d.id }; this.off = null; return false; }
    if (!this.src || this.src.doc !== d.id || !d.layers.some(l => l.id === this.src.layer)) { toast(view.touch ? 'Tap “Set source” first, then the place to clone from.' : 'Ctrl+click first to choose where to clone from.'); return false; }
    this.off ||= { x: e.px - this.src.x, y: e.py - this.src.y };
  },
  extraOverlay(g, px, h) {
    if (!this.src || this.src.doc !== app.doc.id) return;
    const x = this.off ? h.x - this.off.x : this.src.x, y = this.off ? h.y - this.off.y : this.src.y;
    circle(g, x, y, app.opts.size / 2, px);
    g.beginPath(); g.moveTo(x - 5 * px, y); g.lineTo(x + 5 * px, y); g.moveTo(x, y - 5 * px); g.lineTo(x, y + 5 * px); g.strokeStyle = '#e33'; g.stroke();
  },
});

TOOLS.recolor = strokeTool('Recolor', 'Recolor', e => {
  // Precompute the recolored layer; the stroke reveals it.
  const d = app.doc, img = pixelsOf(d.layer.canvas), s = img.data, tol = app.opts.tolerance / 100;
  const to = colorFor(e.right), i0 = (clamp(e.py, 0, d.h - 1) * d.w + clamp(e.px, 0, d.w - 1)) * 4;
  const from = app.opts.recolorFrom === 'other' ? otherColor(e.right) : { r: s[i0], g: s[i0 + 1], b: s[i0 + 2] };
  const max = tol * 441.7;
  for (let i = 0; i < s.length; i += 4) {
    if (!s[i + 3]) continue;
    if (Math.hypot(s[i] - from.r, s[i + 1] - from.g, s[i + 2] - from.b) > max + .5) { s[i + 3] = 0; continue; }
    s[i] += to.r - from.r; s[i + 1] += to.g - from.g; s[i + 2] += to.b - from.b;
  }
  const c = drawnCanvas(d.w, d.h, g => g.putImageData(img, 0, 0));
  return { ...brushOpts(), paint: g => g.drawImage(c, 0, 0) };
});
app.opts.recolorFrom = 'click';

/* ---------- region growing: magic wand, paint bucket ---------- */

function floodRegion(e, d, global) {
  const src = app.opts.sampleAll ? d.recomposite() : d.layer.canvas, { w, h } = d;
  const s = pixelsOf(src).data, out = new Uint8Array(w * h), start = e.py * w + e.px, q = start * 4;
  const A = s[q + 3] / 255, R = s[q] * A, G = s[q + 1] * A, B = s[q + 2] * A, AA = s[q + 3], max = (app.opts.tolerance / 100) ** 2 * 4 * 65025 + .5;
  const same = i => {
    i *= 4;
    const a = s[i + 3] / 255;
    return (s[i] * a - R) ** 2 + (s[i + 1] * a - G) ** 2 + (s[i + 2] * a - B) ** 2 + (s[i + 3] - AA) ** 2 <= max;
  };
  if (global) { for (let i = 0; i < out.length; i++) if (same(i)) out[i] = 1; return out; }
  const stack = [start];
  while (stack.length) {
    const i = stack.pop();
    if (out[i] || !same(i)) continue;
    const row = i - i % w;
    let a = i, b = i;
    while (a > row && !out[a - 1] && same(a - 1)) a--;
    while (b < row + w - 1 && !out[b + 1] && same(b + 1)) b++;
    for (let k = a; k <= b; k++) out[k] = 1;
    for (const o of [-w, w]) {
      if (a + o < 0 || a + o >= out.length) continue;
      for (let k = a + o, prev = false; k <= b + o; k++) {
        const ok = !out[k] && same(k);
        if (ok && !prev) stack.push(k);
        prev = ok;
      }
    }
  }
  return out;
}
const inside = (e, d) => e.px >= 0 && e.py >= 0 && e.px < d.w && e.py < d.h;

TOOLS.bucket = {
  label: 'Paint Bucket',
  down(e) {
    const d = app.doc;
    if (!inside(e, d) || !canPaint()) return;
    const m = maskFromBytes(floodRegion(e, d, !app.opts.contiguous || e.shift), d.w, d.h), base = d.layer.canvas;
    m.g.globalCompositeOperation = 'source-in';
    m.g.fillStyle = fillStyle(m.g, colorFor(e.right), otherColor(e.right));
    m.g.fillRect(0, 0, d.w, d.h);
    paintClipped(d, d.edit(), base, g => g.drawImage(m, 0, 0));
    d.commit('Paint Bucket');
  },
};

/* ---------- selection tools ---------- */

function selModeFor(e) {
  if (e.ctrl && e.right) return 'invert';
  return e.ctrl ? 'add' : e.alt || e.right ? 'subtract' : app.opts.selMode;
}
function applySelection(mask, mode, label) {
  const d = app.doc;
  d.sel = combineSel(d, mask, mode);
  d.commit(label);
}

function dragSelectTool(label, shape) {
  return {
    label, a: null,
    down(e) { this.a = e; this.pts = [[e.x, e.y]]; this.mode = selModeFor(e); this.path = null; },
    move(e) { if (this.a) { view.preview = this.path = shape(this, e); drawOverlay(); } },
    up() {
      const d = app.doc, p = this.path;
      this.a = view.preview = this.path = null;
      if (!p) { if (this.mode === 'replace' && d.sel) { d.sel = null; d.commit('Deselect'); } return; }
      const m = drawnCanvas(d.w, d.h, g => g.fill(p));
      if (!app.opts.aa) hardenMask(m);
      applySelection(m, this.mode, label);
    },
    abort() { this.a = this.path = null; },
    coalesced: true,
  };
}
/** Rectangle from the drag start to e, honouring Shift and the fixed ratio/size options. */
function dragRect(a, e, o = app.opts) {
  if (o.selShape === 'size') return { x: Math.round(e.x), y: Math.round(e.y), w: o.selW, h: o.selH };
  const x0 = Math.round(a.x), y0 = Math.round(a.y);
  let w = Math.round(e.x) - x0, h = Math.round(e.y) - y0;
  const ratio = o.selShape === 'ratio' ? o.selW / o.selH : e.shift ? 1 : 0;
  if (ratio) {
    const W = Math.max(Math.abs(w), Math.abs(h) * ratio);
    w = Math.round(W) * (Math.sign(w) || 1); h = Math.round(W / ratio) * (Math.sign(h) || 1);
  }
  return { x: Math.min(x0, x0 + w), y: Math.min(y0, y0 + h), w: Math.abs(w), h: Math.abs(h) };
}
TOOLS.rect = dragSelectTool('Rectangle Select', (t, e) => {
  const r = t.box = dragRect(t.a, e), p = new Path2D();
  if (!r.w || !r.h) return null;
  p.rect(r.x, r.y, r.w, r.h);
  return p;
});
TOOLS.ellipse = dragSelectTool('Ellipse Select', (t, e) => {
  const r = t.box = dragRect(t.a, e), p = new Path2D();
  if (!r.w || !r.h) return null;
  p.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, 7);
  return p;
});
TOOLS.lasso = dragSelectTool('Lasso Select', (t, e) => {
  t.pts.push([e.x, e.y]);
  if (t.pts.length < 3) return null;
  const p = new Path2D();
  t.pts.forEach(([x, y]) => p.lineTo(x, y));
  p.closePath();
  return p;
});
TOOLS.wand = {
  label: 'Magic Wand',
  down(e) {
    const d = app.doc;
    if (inside(e, d)) applySelection(maskFromBytes(floodRegion(e, d, !app.opts.contiguous || e.shift), d.w, d.h), selModeFor({ ...e, shift: false }), 'Magic Wand');
  },
};

/* ---------- transformable box shared by move tools and shapes ---------- */

const HANDLES = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };

class Box {
  constructor(b) { this.w = b.w; this.h = b.h; this.cx = b.x + b.w / 2; this.cy = b.y + b.h / 2; this.a = 0; }
  world(x, y) { const c = Math.cos(this.a), s = Math.sin(this.a); return [this.cx + x * c - y * s, this.cy + x * s + y * c]; }
  local(x, y) { const c = Math.cos(this.a), s = Math.sin(this.a); x -= this.cx; y -= this.cy; return [x * c + y * s, y * c - x * s]; }
  /** Position of a handle; `rot` floats above the top edge. */
  at(n, px) { return n === 'rot' ? this.world(0, -Math.abs(this.h) / 2 - (view.touch ? 36 : 22) * px) : this.world(HANDLES[n][0] * this.w / 2, HANDLES[n][1] * this.h / 2); }
  hit(e) {
    const px = 1 / app.doc.zoom;
    // on a small box, wide touch targets would leave no room to grab the middle
    let best = Math.min(Math.abs(this.w), Math.abs(this.h)) / px < 70 ? Math.min(12, gripRadius()) * px : gripRadius() * px, hit = null;
    for (const n of ['rot', ...Object.keys(HANDLES)]) { const [x, y] = this.at(n, px), r = Math.hypot(e.x - x, e.y - y); if (r < best) { best = r; hit = n; } }
    return hit;
  }
  contains(e) { const [x, y] = this.local(e.x, e.y); return Math.abs(x) <= Math.abs(this.w / 2) && Math.abs(y) <= Math.abs(this.h / 2); }
  start(handle, e) { this.drag = { handle, x: e.x, y: e.y, ...{ cx: this.cx, cy: this.cy, w: this.w, h: this.h, a: this.a } }; }
  /** Continue a drag; pixel-aligned while the box is not rotated. */
  move(e) {
    const o = this.drag, snap = this.a === 0 ? Math.round : v => v;
    if (o.handle === 'move') {
      let dx = Math.round(e.x - o.x), dy = Math.round(e.y - o.y);
      if (e.shift && !e.locked) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
      this.cx = o.cx + dx; this.cy = o.cy + dy;
    } else if (o.handle === 'rot') {
      this.a = Math.atan2(e.y - o.cy, e.x - o.cx) + Math.PI / 2;
      if (e.shift) this.a = Math.round(this.a / (Math.PI / 12)) * Math.PI / 12;
    } else {
      const [sx, sy] = HANDLES[o.handle], c = Math.cos(o.a), s = Math.sin(o.a);
      const ax = o.cx - (sx * o.w / 2) * c + (sy * o.h / 2) * s, ay = o.cy - (sx * o.w / 2) * s - (sy * o.h / 2) * c; // opposite corner stays put
      const u = (e.x - ax) * c + (e.y - ay) * s, v = (e.y - ay) * c - (e.x - ax) * s;
      let w = sx ? snap(u * sx) : o.w, h = sy ? snap(v * sy) : o.h;
      if (e.shift && sx && sy && o.w && o.h) {
        const k = Math.max(Math.abs(w / o.w), Math.abs(h / o.h));
        w = snap(k * Math.abs(o.w)) * (Math.sign(w) || 1); h = snap(k * Math.abs(o.h)) * (Math.sign(h) || 1);
      }
      this.w = w || 1; this.h = h || 1;
      const X = sx * this.w / 2, Y = sy * this.h / 2;
      this.cx = ax + X * c - Y * s; this.cy = ay + X * s + Y * c;
    }
  }
  cursor(e) {
    const n = this.hit(e);
    if (n === 'rot') return 'grab';
    if (!n) return 'move';
    const [x, y] = this.at(n, 0), a = Math.atan2(y - this.cy, x - this.cx);
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((Math.round(a / (Math.PI / 4)) % 4) + 4) % 4];
  }
  draw(g, px) {
    const p = new Path2D();
    for (const n of ['nw', 'ne', 'se', 'sw']) p.lineTo(...this.at(n, px));
    p.closePath();
    const [tx, ty] = this.world(0, -Math.abs(this.h) / 2);
    p.moveTo(tx, ty); p.lineTo(...this.at('rot', px));
    g.lineWidth = px; g.strokeStyle = 'rgba(40,130,230,.9)'; g.stroke(p);
    for (const n of Object.keys(HANDLES)) handle(g, ...this.at(n, px), px);
    handle(g, ...this.at('rot', px), px, true);
  }
}
const gripRadius = () => view.touch ? 22 : 8;
function handle(g, x, y, px, round) {
  if (view.touch) px *= 1.6;
  g.beginPath();
  if (round) g.arc(x, y, 5 * px, 0, 7); else g.rect(x - 4 * px, y - 4 * px, 8 * px, 8 * px);
  g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#1b6fd0'; g.lineWidth = 1.5 * px; g.stroke();
}

/* ---------- move selected pixels / move selection ---------- */

function moveTool(label, pixels) {
  return {
    label, pending: null, cursor: 'move',
    bounds() { const d = app.doc; return d.sel ? d.sel.bounds : pixels ? d.rect : null; },
    box() { const b = this.pending ? null : this.bounds(); return this.pending?.box || (b && new Box(b)); },
    /** Edit `float` (or only the selection when null) over `base`. */
    begin(o) {
      this.pending = { ...o, box: new Box(o.from), target: o.float && app.doc.edit() };
      this.refresh();
      refreshPending();
    },
    lift(copy) {
      const d = app.doc, b = this.bounds();
      if (!pixels) return this.begin({ from: b, label });
      const src = d.layer.canvas, float = cropCanvas(src, b), base = copy ? src : cloneCanvas(src);
      if (d.sel) {
        float.g.globalCompositeOperation = 'destination-in'; float.g.drawImage(d.sel.mask, -b.x, -b.y);
        if (!copy) { base.g.globalCompositeOperation = 'destination-out'; base.g.drawImage(d.sel.mask, 0, 0); }
      } else if (!copy) base.g.clearRect(0, 0, d.w, d.h);
      this.begin({ from: b, float, base, label });
    },
    down(e) {
      if (!this.bounds()) return toast('Nothing is selected.');
      if (pixels && !this.pending && !canPaint()) return;
      const h = this.box().hit(e);
      if (!this.pending) this.lift(e.ctrl);
      this.pending.box.start(h || 'move', e);
      this.dragging = true;
    },
    move(e) { if (this.dragging) { this.pending.box.move(e); this.refresh(); } },
    up() { this.dragging = false; },
    nudge(dx, dy) {
      if (!this.bounds() || (pixels && !this.pending && !canPaint())) return;
      if (!this.pending) this.lift();
      this.pending.box.cx += dx; this.pending.box.cy += dy;
      this.refresh();
    },
    /** Maps the original bounds (local coordinates) to the box. */
    matrix() {
      const { box: b, from } = this.pending;
      return new DOMMatrix().translate(b.cx, b.cy).rotate(b.a * 180 / Math.PI).scale(b.w / from.w, b.h / from.h).translate(-from.w / 2, -from.h / 2);
    },
    refresh() {
      const p = this.pending, d = app.doc;
      if (!p) return;
      const m = this.matrix();
      view.antsMatrix = m.translate(-p.from.x, -p.from.y);
      if (p.float) {
        const g = p.target.g;
        g.clearRect(0, 0, d.w, d.h);
        g.drawImage(p.base, 0, 0);
        g.save(); g.setTransform(m);
        g.imageSmoothingEnabled = app.opts.resample === 'smooth'; g.imageSmoothingQuality = 'high';
        g.drawImage(p.float, 0, 0);
        g.restore();
        d.touch();
      } else requestRender();
    },
    finish() {
      const p = this.pending, d = app.doc, m = view.antsMatrix, local = this.matrix();
      this.pending = null; this.dragging = false; view.antsMatrix = null;
      if (m.isIdentity && !p.paste) return d.revert();
      if (p.paste || d.sel) d.sel = makeSel(drawnCanvas(d.w, d.h, g => {
        g.setTransform(local);
        // cropping the mask first keeps straight edges sharp when scaling
        p.paste ? g.fillRect(0, 0, p.from.w, p.from.h) : g.drawImage(cropCanvas(d.sel.mask, p.from), 0, 0);
        g.setTransform(1, 0, 0, 1, 0, 0);
      }));
      d.commit(p.label);
    },
    cancel() { this.pending = null; this.dragging = false; app.doc.revert(); },
    cursorAt(e) { return this.box()?.cursor(e) || 'not-allowed'; },
    overlay(g, px) { this.box()?.draw(g, px); },
  };
}
TOOLS.move = moveTool('Move Selected Pixels', true);
TOOLS.moveSel = moveTool('Move Selection', false);

/** Drop an image on the active layer as floating pixels, ready to be moved or scaled. */
function floatImage(canvas, x, y, label) {
  const d = app.doc, from = { x, y, w: canvas.width, h: canvas.height };
  setTool('move');
  d.sel = makeSel(drawnCanvas(d.w, d.h, g => g.fillRect(x, y, from.w, from.h)));
  TOOLS.move.begin({ from, float: canvas, base: d.layer.canvas, label, paste: true });
}

/* ---------- objects that stay editable until finished: shapes, lines, gradient, text ---------- */

function objectTool(label, impl) {
  return {
    label, pending: null,
    begin(o) { const d = app.doc; this.pending = { ...o, base: d.layer.canvas, target: d.edit() }; refreshPending(); },
    refresh() {
      const p = this.pending;
      if (p) paintClipped(app.doc, p.target, p.base, g => this.draw(g, p), p.op);
    },
    finish() { const p = this.pending; this.pending = null; this.empty?.(p) ? app.doc.revert() : app.doc.commit(p.label || label); },
    cancel() { this.pending = null; app.doc.revert(); },
    ...impl,
  };
}

const poly = (...p) => (g, w, h) => { for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * w, p[i + 1] * h); g.closePath(); };
const regular = (n, inner) => (g, w, h) => {
  const k = inner ? n * 2 : n;
  for (let i = 0; i < k; i++) { const a = i / k * 2 * Math.PI - Math.PI / 2, r = inner && i % 2 ? inner / 2 : .5; g.lineTo((.5 + Math.cos(a) * r) * w, (.5 + Math.sin(a) * r) * h); }
  g.closePath();
};
/** Shape outlines in a w*h box; the context is already positioned. */
const SHAPES = {
  rect: ['Rectangle', (g, w, h) => g.rect(0, 0, w, h)],
  rounded: ['Rounded rectangle', (g, w, h) => g.roundRect(0, 0, w, h, Math.min(w, h) * .2)],
  ellipse: ['Ellipse', (g, w, h) => g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7)],
  triangle: ['Triangle', poly(.5, 0, 1, 1, 0, 1)],
  rightTriangle: ['Right triangle', poly(0, 0, 1, 1, 0, 1)],
  diamond: ['Diamond', poly(.5, 0, 1, .5, .5, 1, 0, .5)],
  parallelogram: ['Parallelogram', poly(.25, 0, 1, 0, .75, 1, 0, 1)],
  trapezoid: ['Trapezoid', poly(.22, 0, .78, 0, 1, 1, 0, 1)],
  pentagon: ['Pentagon', regular(5)], hexagon: ['Hexagon', regular(6)], octagon: ['Octagon', regular(8)],
  star4: ['4-point star', regular(4, .4)], star5: ['5-point star', regular(5, .382)], star6: ['6-point star', regular(6, .577)],
  arrowRight: ['Arrow', poly(0, .28, .6, .28, .6, 0, 1, .5, .6, 1, .6, .72, 0, .72)],
  arrowBoth: ['Double arrow', poly(0, .5, .28, 0, .28, .28, .72, .28, .72, 0, 1, .5, .72, 1, .72, .72, .28, .72, .28, 1)],
  chevron: ['Chevron', poly(0, 0, .65, 0, 1, .5, .65, 1, 0, 1, .35, .5)],
  heart: ['Heart', (g, w, h) => { g.moveTo(w * .5, h); g.bezierCurveTo(-w * .35, h * .45, w * .15, -h * .3, w * .5, h * .22); g.bezierCurveTo(w * .85, -h * .3, w * 1.35, h * .45, w * .5, h); g.closePath(); }],
  lightning: ['Lightning', poly(.4, 0, .78, .36, .62, .42, .92, .7, .76, .74, 1, 1, .5, .8, .62, .74, .28, .54, .42, .48, 0, .2)],
  bubble: ['Speech bubble', (g, w, h) => { const b = h * .75, r = Math.min(w, b) * .2; g.moveTo(r, 0); g.arcTo(w, 0, w, b, r); g.arcTo(w, b, 0, b, r); g.lineTo(w * .42, b); g.lineTo(w * .18, h); g.lineTo(w * .22, b); g.arcTo(0, b, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.closePath(); }],
  check: ['Check mark', poly(0, .55, .14, .4, .37, .64, .85, .06, 1, .2, .38, .95)],
  cross: ['Cross', poly(.33, 0, .67, 0, .67, .33, 1, .33, 1, .67, .67, .67, .67, 1, .33, 1, .33, .67, 0, .67, 0, .33, .33, .33)],
};
const DASHES = { solid: [], dash: [3, 2], dot: [.01, 2], dashdot: [3, 2, .01, 2] };

function applyPen(g, color) {
  const { size, dash } = app.opts;
  g.lineWidth = size; g.strokeStyle = css(color);
  g.setLineDash(DASHES[dash].map(v => v * size));
  g.lineCap = dash === 'dot' || dash === 'dashdot' ? 'round' : 'butt';
}

TOOLS.shape = objectTool('Shape', {
  down(e) {
    const p = this.pending;
    if (p) {
      const h = p.box.hit(e) || (p.box.contains(e) && 'move');
      if (h) { p.box.start(h, e); this.drag = true; return; }
      finishTool();
    }
    if (canPaint()) this.start = e;
  },
  move(e) {
    const s = this.start;
    if (s) {
      const r = dragRect(s, e, {});
      if (!r.w || !r.h) return;
      if (!this.pending) this.begin({ label: SHAPES[app.opts.shape][0], right: s.right });
      this.pending.box = new Box(r);
    } else if (this.drag) this.pending.box.move(e);
    else return;
    this.refresh();
  },
  up() { this.start = null; this.drag = false; },
  nudge(dx, dy) { const p = this.pending; if (p) { p.box.cx += dx; p.box.cy += dy; this.refresh(); } },
  draw(g, p) {
    const { box: b } = p, w = Math.abs(b.w), h = Math.abs(b.h), mode = app.opts.shapeDraw;
    g.save();
    g.translate(b.cx, b.cy); g.rotate(b.a); g.scale(Math.sign(b.w), Math.sign(b.h)); g.translate(-w / 2, -h / 2);
    g.beginPath();
    SHAPES[app.opts.shape][1](g, w, h);
    const a = colorFor(p.right), o = otherColor(p.right);
    if (mode !== 'outline') { g.fillStyle = mode === 'both' ? css(o) : fillStyle(g, a, o); g.fill(); }
    if (mode !== 'fill') { g.lineJoin = 'miter'; applyPen(g, a); g.stroke(); }
    g.restore();
  },
  cursorAt(e) { const b = this.pending?.box; return b && (b.hit(e) || b.contains(e)) ? b.cursor(e) : 'crosshair'; },
  overlay(g, px) { if (!this.start) this.pending?.box.draw(g, px); },
});

/** Index of the control point under the cursor, or -1. */
const hitPoint = (pts, e) => pts.findIndex(p => Math.hypot(p[0] - e.x, p[1] - e.y) < gripRadius() / app.doc.zoom);
/** Constrain p to 15 degree steps around o. */
function snapAngle(o, p) {
  const s = Math.PI / 12, a = Math.round(Math.atan2(p[1] - o[1], p[0] - o[0]) / s) * s, r = Math.hypot(p[0] - o[0], p[1] - o[1]);
  return [o[0] + Math.cos(a) * r, o[1] + Math.sin(a) * r];
}

TOOLS.line = objectTool('Line / Curve', {
  down(e) {
    if (this.pending) {
      this.i = hitPoint(this.pending.pts, e);
      if (this.i >= 0) return;
      finishTool();
    }
    if (canPaint()) this.start = [e.x, e.y];
  },
  move(e) {
    let q = [e.x, e.y];
    if (this.start) {
      const s = this.start;
      if (e.shift) q = snapAngle(s, q);
      if (!this.pending) { if (Math.hypot(q[0] - s[0], q[1] - s[1]) < 1) return; this.begin({ right: e.right }); }
      this.pending.pts = [0, 1, 2, 3].map(i => [s[0] + (q[0] - s[0]) * i / 3, s[1] + (q[1] - s[1]) * i / 3]);
    } else if (this.i >= 0 && this.pending) this.pending.pts[this.i] = q;
    else return;
    this.refresh();
  },
  up() { this.start = null; this.i = -1; },
  nudge(dx, dy) { if (this.pending) { for (const q of this.pending.pts) { q[0] += dx; q[1] += dy; } this.refresh(); } },
  draw(g, p) {
    const o = app.opts, w = o.size, P = p.pts, color = colorFor(p.right);
    // spline through the points as cubic segments, or a single Bezier
    const seg = o.curve === 'bezier' ? [P] : [0, 1, 2].map(i => {
      const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(3, i + 2)];
      return [b, [0, 1].map(k => b[k] + (c[k] - a[k]) / 6), [0, 1].map(k => c[k] - (d[k] - b[k]) / 6), c];
    });
    const dir = (a, others) => { const b = others.find(q => Math.hypot(q[0] - a[0], q[1] - a[1]) > .01) || a; return Math.atan2(a[1] - b[1], a[0] - b[0]); };
    const last = seg[seg.length - 1], ends = [[o.capStart, P[0], dir(P[0], [seg[0][1], seg[0][2], P[3]])], [o.capEnd, P[3], dir(P[3], [last[2], last[1], P[0]])]];
    const L = Math.max(10, w * 3.5);
    g.save();
    applyPen(g, { ...color, a: 255 }); g.lineJoin = 'round';
    if (o.dash === 'solid' && ends.every(c => c[0] !== 'arrow')) g.lineCap = 'butt';
    g.beginPath();
    const S = [...P[0]], E = [...P[3]]; // stop short under arrow heads
    if (ends[0][0] === 'arrow') { S[0] -= Math.cos(ends[0][2]) * L * .7; S[1] -= Math.sin(ends[0][2]) * L * .7; }
    if (ends[1][0] === 'arrow') { E[0] -= Math.cos(ends[1][2]) * L * .7; E[1] -= Math.sin(ends[1][2]) * L * .7; }
    g.moveTo(...S);
    seg.forEach((s, i) => g.bezierCurveTo(...s[1], ...s[2], ...(i === seg.length - 1 ? E : s[3])));
    g.stroke();
    g.setLineDash([]); g.fillStyle = g.strokeStyle;
    for (const [cap, [x, y], a] of ends) {
      if (cap === 'round') { g.beginPath(); g.arc(x, y, w / 2, 0, 7); g.fill(); }
      if (cap === 'arrow') {
        g.beginPath(); g.moveTo(x, y);
        for (const s of [-1, 1]) g.lineTo(x - Math.cos(a + s * .45) * L, y - Math.sin(a + s * .45) * L);
        g.closePath(); g.fill();
      }
    }
    if (color.a < 255) { g.globalCompositeOperation = 'destination-in'; g.fillStyle = `rgba(0,0,0,${color.a / 255})`; g.fillRect(0, 0, app.doc.w, app.doc.h); }
    g.restore();
  },
  cursorAt(e) { return this.pending && hitPoint(this.pending.pts, e) >= 0 ? 'move' : 'crosshair'; },
  overlay(g, px) { this.pending?.pts.forEach(p => handle(g, ...p, px, true)); },
});

TOOLS.gradient = objectTool('Gradient', {
  down(e) {
    if (this.pending) {
      this.i = hitPoint(this.pending.pts, e);
      if (this.i >= 0) return;
      finishTool();
    }
    if (canPaint()) this.start = [e.x, e.y];
  },
  move(e) {
    let q = [e.x, e.y];
    if (this.start) {
      if (e.shift) q = snapAngle(this.start, q);
      if (!this.pending) this.begin({ right: e.right });
      this.pending.pts = [this.start, q];
    } else if (this.i >= 0 && this.pending) this.pending.pts[this.i] = e.shift ? snapAngle(this.pending.pts[1 - this.i], q) : q;
    else return;
    this.refresh();
  },
  up() { this.start = null; this.i = -1; },
  draw(g, p) {
    const o = app.opts, [[x0, y0], [x1, y1]] = p.pts, { w, h } = app.doc, r = Math.hypot(x1 - x0, y1 - y0) || .01;
    let a = colorFor(p.right), b = otherColor(p.right);
    p.op = 'source-over';
    // Transparency mode erases: opaque means "removed"
    if (o.gradMode === 'alpha') { a = { r: 0, g: 0, b: 0, a: 0 }; b = { r: 0, g: 0, b: 0, a: 255 }; p.op = 'destination-out'; }
    if (o.gradient === 'diamond') {
      const img = new ImageData(w, h), d = img.data, c = (x1 - x0) / r / r, s = (y1 - y0) / r / r;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
        const u = x + .5 - x0, v = y + .5 - y0, t = Math.min(1, Math.abs(u * c + v * s) + Math.abs(v * c - u * s));
        d[i] = a.r + (b.r - a.r) * t; d[i + 1] = a.g + (b.g - a.g) * t; d[i + 2] = a.b + (b.b - a.b) * t; d[i + 3] = a.a + (b.a - a.a) * t;
      }
      return g.putImageData(img, 0, 0);
    }
    const G = o.gradient === 'radial' ? g.createRadialGradient(x0, y0, 0, x0, y0, r)
      : o.gradient === 'conical' ? g.createConicGradient(Math.atan2(y1 - y0, x1 - x0), x0, y0)
      : o.gradient === 'reflected' ? g.createLinearGradient(2 * x0 - x1, 2 * y0 - y1, x1, y1) : g.createLinearGradient(x0, y0, x1, y1);
    const stops = { reflected: [b, a, b], conical: [a, b, a] }[o.gradient] || [a, b];
    stops.forEach((c, i) => G.addColorStop(i / (stops.length - 1), css(c)));
    g.fillStyle = G; g.fillRect(0, 0, w, h);
  },
  cursorAt(e) { return this.pending && hitPoint(this.pending.pts, e) >= 0 ? 'move' : 'crosshair'; },
  overlay(g, px) {
    const p = this.pending?.pts;
    if (!p) return;
    const l = new Path2D(); l.moveTo(...p[0]); l.lineTo(...p[1]);
    strokeAnts(g, l, false);
    p.forEach(q => handle(g, ...q, px, true));
  },
});

/* Typing goes to a hidden <textarea>, which gives us IME, clipboard and caret movement. */
TOOLS.text = objectTool('Text', {
  cursor: 'text',
  input: () => $('#textInput'),
  font: () => { const o = app.opts; return `${o.italic ? 'italic ' : ''}${o.bold ? 'bold ' : ''}${o.fontSize}px ${JSON.stringify(o.font)}, sans-serif`; },
  layout() {
    const o = app.opts, g = this.meter ||= makeCanvas(1, 1).g, p = this.pending;
    g.font = this.font();
    let i = 0;
    const lh = o.fontSize * 1.25, k = { left: 0, center: .5, right: 1 }[o.align];
    return this.input().value.split('\n').map((t, n) => {
      const w = g.measureText(t).width, l = { t, w, i, x: p.x - w * k, y: p.y + n * lh, h: lh };
      i += t.length + 1;
      return l;
    });
  },
  xAt(l, i) { return l.x + this.meter.measureText(l.t.slice(0, i)).width; },
  down(e) {
    const p = this.pending;
    if (p) {
      if (this.onGrip(e)) { this.drag = { x: e.x - p.x, y: e.y - p.y }; return; }
      const l = this.layout().find(l => e.y >= l.y && e.y < l.y + l.h && e.x >= l.x - 4 && e.x <= l.x + l.w + 4);
      if (l) { this.anchor = this.indexAt(l, e.x); this.input().setSelectionRange(this.anchor, this.anchor); return; }
      finishTool();
    }
    if (!canPaint()) return;
    this.input().value = '';
    this.begin({ x: Math.round(e.x), y: Math.round(e.y - app.opts.fontSize * .6), right: e.right });
    setTimeout(() => this.input().focus());
  },
  move(e) {
    const p = this.pending;
    if (!p) return;
    if (this.drag) { p.x = Math.round(e.x - this.drag.x); p.y = Math.round(e.y - this.drag.y); this.refresh(); }
    else if (this.anchor != null) {
      const ls = this.layout(), l = ls[clamp(Math.floor((e.y - p.y) / ls[0].h), 0, ls.length - 1)], i = this.indexAt(l, e.x);
      this.input().setSelectionRange(Math.min(i, this.anchor), Math.max(i, this.anchor));
    }
  },
  up() { this.drag = this.anchor = null; if (this.pending) this.input().focus(); },
  indexAt(l, x) { let i = 0; while (i < l.t.length && this.xAt(l, i + 1) - (this.xAt(l, i + 1) - this.xAt(l, i)) / 2 < x) i++; return l.i + i; },
  gripAt() { const ls = this.layout(), l = ls[ls.length - 1]; return [Math.max(...ls.map(l => l.x + l.w)) + 14 / app.doc.zoom, l.y + l.h + 8 / app.doc.zoom]; },
  onGrip(e) { const [x, y] = this.gripAt(); return Math.hypot(e.x - x, e.y - y) < gripRadius() / app.doc.zoom; },
  /** Scroll so the caret stays above the on-screen keyboard. */
  reveal() {
    const d = app.doc, i = this.input().selectionEnd, l = this.layout().findLast(l => l.i <= i), y = d.oy + l.y * d.zoom, x = d.ox + this.xAt(l, i - l.i) * d.zoom, h = l.h * d.zoom, m = phone.matches ? 70 : 12; // Apply and Cancel float at the bottom on phones
    if (y + h > view.h - m) d.oy -= Math.round(y + h - view.h + m); else if (y < 24) d.oy += Math.round(24 - y);
    if (x > view.w - 16) d.ox -= Math.round(x - view.w + 16); else if (x < 24) d.ox += Math.round(24 - x);
    requestRender();
  },
  draw(g, p) {
    const o = app.opts, th = Math.max(1, o.fontSize / 16);
    g.font = this.font(); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = fillStyle(g, colorFor(p.right), otherColor(p.right));
    for (const l of this.layout()) {
      const base = l.y + o.fontSize;
      g.fillText(l.t, l.x, base);
      if (o.underline) g.fillRect(l.x, base + th * 1.5, l.w, th);
      if (o.strike) g.fillRect(l.x, base - o.fontSize * .3, l.w, th);
    }
  },
  empty() { const t = this.input(), none = !t.value.trim(); t.blur(); return none; },
  cursorAt(e) { return this.pending && this.onGrip(e) ? 'move' : 'text'; },
  overlay(g, px) {
    if (!this.pending) return;
    const { selectionStart: a, selectionEnd: b } = this.input();
    for (const l of this.layout()) {
      const s = Math.max(a, l.i), e = Math.min(b, l.i + l.t.length);
      if (s < e) { g.fillStyle = 'rgba(40,130,230,.35)'; const x = this.xAt(l, s - l.i); g.fillRect(x, l.y, this.xAt(l, e - l.i) - x, l.h); }
      if (a === b && a >= l.i && a <= l.i + l.t.length) { const x = this.xAt(l, a - l.i); g.fillStyle = '#fff'; g.fillRect(x - px, l.y, 3 * px, l.h); g.fillStyle = '#000'; g.fillRect(x, l.y, px, l.h); }
    }
    handle(g, ...this.gripAt(), px);
  },
});

/* ---------- picker, zoom, pan ---------- */

TOOLS.picker = {
  label: 'Color Picker',
  down(e) { this.on = true; this.move(e); },
  move(e) {
    const d = app.doc;
    if (!this.on || !inside(e, d)) return;
    const r = (app.opts.pickSize - 1) / 2, b = intersect({ x: e.px - r, y: e.py - r, w: 2 * r + 1, h: 2 * r + 1 }, d.rect);
    const s = (app.opts.sampleAll ? d.recomposite() : d.layer.canvas).g.getImageData(b.x, b.y, b.w, b.h).data, t = [0, 0, 0, 0];
    for (let i = 0; i < s.length; i += 4) { const a = s[i + 3]; t[0] += s[i] * a; t[1] += s[i + 1] * a; t[2] += s[i + 2] * a; t[3] += a; }
    const k = t[3] || 1;
    setColor(e.right ? 'secondary' : 'primary', { r: Math.round(t[0] / k), g: Math.round(t[1] / k), b: Math.round(t[2] / k), a: Math.round(t[3] / (s.length / 4)) });
  },
  up() {
    this.on = false;
    if (app.opts.pickThen === 'return' && app.prevTool) setTool(Object.keys(TOOLS).find(k => TOOLS[k] === app.prevTool));
  },
};
TOOLS.zoom = {
  label: 'Zoom', cursor: 'zoom-in',
  down(e) { this.a = e; },
  move(e) {
    if (!this.a) return;
    const r = dragRect(this.a, { ...e, shift: false }, {});
    this.r = Math.max(r.w, r.h) * app.doc.zoom > 8 ? r : null;
    view.preview = null;
    if (this.r) { view.preview = new Path2D(); view.preview.rect(r.x, r.y, r.w, r.h); }
  },
  abort() { this.a = this.r = null; },
  up(e) {
    const r = this.r;
    if (this.a) r && r.w && r.h ? zoomToRect(r) : stepZoom(this.a.right || e.alt ? -1 : 1, e.sx, e.sy);
    this.a = this.r = view.preview = null;
  },
};
TOOLS.pan = {
  label: 'Pan', cursor: 'grab',
  down(e) { this.p = e; },
  move(e) { if (this.p) { pan(e.sx - this.p.sx, e.sy - this.p.sy); this.p = e; } },
  up() { this.p = null; },
};
