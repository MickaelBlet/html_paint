'use strict';
/* Viewport: rendering, zoom/pan, rulers and the marching ants overlay. */

const view = { base: null, over: null, w: 0, h: 0, dpr: 1, need: 0, hover: null, touch: false, antsMatrix: null, preview: null };
const RULER = 18;

function initView() {
  view.base = $('#view').getContext('2d');
  view.over = $('#overlay').getContext('2d');
  new ResizeObserver(() => resizeView()).observe($('#stage'));
  setInterval(() => app.doc?.sel && !document.hidden && drawOverlay(), 120);
}

/** Refit when the window changes; when only the options bar wrapped, keep the image where it is on screen. */
function resizeView(refit = false) {
  const s = $('#stage'), r = s.getBoundingClientRect(), win = `${innerWidth}x${innerHeight}`;
  const typing = !!TOOLS.text.pending; // the on-screen keyboard is no reason to zoom out
  if (typing) refit = false; else if (win !== view.win) refit = true;
  if (!refit) for (const d of app.docs) { d.ox = Math.round(d.ox + view.left - r.left); d.oy = Math.round(d.oy + view.top - r.top); }
  if (!typing) view.win = win;
  Object.assign(view, { left: r.left, top: r.top });
  view.dpr = devicePixelRatio || 1;
  view.w = s.clientWidth; view.h = s.clientHeight;
  for (const c of [view.base.canvas, view.over.canvas]) {
    c.width = Math.round(view.w * view.dpr);
    c.height = Math.round(view.h * view.dpr);
  }
  if (refit && app.doc) app.doc.fitted ? fitView() : clampPan();
  if (typing) TOOLS.text.reveal();
  requestRender();
}

function requestRender() {
  if (!view.need) view.need = requestAnimationFrame(() => { view.need = 0; render(); });
}

let checker = null;
function checkerPattern(g) {
  return checker ||= g.createPattern(drawnCanvas(16, 16, c => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#ccc'; c.fillRect(0, 0, 8, 8); c.fillRect(8, 8, 8, 8);
  }), 'repeat');
}

function render() {
  const d = app.doc, g = view.base;
  if (!d || !view.w) return;
  app.tool?.stroke?.flush();
  const comp = d.recomposite(), z = d.zoom;
  g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  g.clearRect(0, 0, view.w, view.h);
  // only draw the visible part, in whole source pixels
  const v = intersect({ x: Math.floor(-d.ox / z), y: Math.floor(-d.oy / z), w: Math.ceil(view.w / z) + 2, h: Math.ceil(view.h / z) + 2 }, d.rect);
  if (v.w > 0 && v.h > 0) {
    const X = d.ox + v.x * z, Y = d.oy + v.y * z, W = v.w * z, H = v.h * z;
    g.save();
    g.translate(d.ox, d.oy);
    g.fillStyle = checkerPattern(g);
    g.fillRect(X - d.ox, Y - d.oy, W, H);
    g.restore();
    g.imageSmoothingEnabled = z * view.dpr < 1;
    g.imageSmoothingQuality = 'medium';
    g.drawImage(comp, v.x, v.y, v.w, v.h, X, Y, W, H);
    if (app.view.grid && z >= 8) {
      g.beginPath();
      for (let x = v.x; x <= v.x + v.w; x++) { const p = Math.round(d.ox + x * z) + .5; g.moveTo(p, Y); g.lineTo(p, Y + H); }
      for (let y = v.y; y <= v.y + v.h; y++) { const p = Math.round(d.oy + y * z) + .5; g.moveTo(X, p); g.lineTo(X + W, p); }
      g.strokeStyle = 'rgba(128,128,128,.35)'; g.lineWidth = 1; g.stroke();
    }
  }
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1;
  g.strokeRect(d.ox - .5, d.oy - .5, d.w * z + 1, d.h * z + 1);
  drawOverlay();
}

/** Stroke a document-space path in constant-width black/white dashes. */
function strokeAnts(g, path, animated = true) {
  const z = app.doc.zoom, t = animated ? performance.now() / 60 % 8 : 0;
  g.lineWidth = 1 / z;
  g.setLineDash([]); g.strokeStyle = '#fff'; g.stroke(path);
  g.setLineDash([4 / z, 4 / z]); g.lineDashOffset = -t / z; g.strokeStyle = '#000'; g.stroke(path);
  g.setLineDash([]);
}

function drawOverlay() {
  const d = app.doc, g = view.over;
  if (!d) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(view.dpr * d.zoom, 0, 0, view.dpr * d.zoom, view.dpr * d.ox, view.dpr * d.oy);
  if (d.sel) {
    let p = d.sel.path;
    if (view.antsMatrix) { p = new Path2D(); p.addPath(d.sel.path, view.antsMatrix); }
    strokeAnts(g, p);
  }
  if (view.preview) strokeAnts(g, view.preview, false);
  app.tool?.overlay?.(g, 1 / d.zoom);
  if (app.view.rulers) drawRulers(g);
}

function drawRulers(g) {
  const d = app.doc, z = d.zoom, st = getComputedStyle(document.documentElement);
  const bg = st.getPropertyValue('--panel'), fg = st.getPropertyValue('--muted'), line = st.getPropertyValue('--line'), accent = st.getPropertyValue('--accent');
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(s => s * z >= 60) || 10000;
  g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  g.font = '9px system-ui, sans-serif'; g.textBaseline = 'top'; g.textAlign = 'left'; g.lineWidth = 1;
  for (const vert of [false, true]) {
    const len = vert ? view.h : view.w, o = vert ? d.oy : d.ox;
    g.save();
    if (vert) g.transform(0, 1, 1, 0, 0, 0); // draw along y with the same code
    g.fillStyle = bg; g.fillRect(0, 0, len, RULER);
    g.strokeStyle = fg; g.beginPath();
    const sub = step / (step % 5 ? 4 : 5);
    for (let i = Math.floor(-o / z / sub); i * sub * z + o < len; i++) {
      const p = Math.round(i * sub * z + o) + .5, major = Math.abs(i * sub % step) < 1e-6;
      if (!major && sub * z < 5) continue;
      g.moveTo(p, major ? 4 : 13); g.lineTo(p, RULER);
    }
    g.stroke();
    g.strokeStyle = line; g.beginPath(); g.moveTo(0, RULER - .5); g.lineTo(len, RULER - .5); g.stroke();
    if (view.hover) { g.fillStyle = accent; g.fillRect(Math.floor((vert ? view.hover.y : view.hover.x) * z + o), 0, 1, RULER); }
    g.restore();
    g.fillStyle = fg;
    for (let i = Math.floor(-o / z / step); i * step * z + o < len; i++) {
      const p = i * step * z + o + 3;
      if (!vert) { g.fillText(i * step, p, 3); continue; }
      g.save(); g.translate(3, p + 1); g.rotate(Math.PI / 2); g.textBaseline = 'bottom'; g.fillText(i * step, 0, 0); g.restore();
    }
  }
  g.fillStyle = bg; g.fillRect(0, 0, RULER, RULER);
}

/* ---------- zoom and pan ---------- */

const ZOOMS = [.01, .02, .03, .05, .08, .12, .17, .25, .33, .5, .67, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 28, 32, 48, 64];

function clampPan() {
  const d = app.doc, m = 60;
  d.ox = clamp(d.ox, m - d.w * d.zoom, view.w - m);
  d.oy = clamp(d.oy, m - d.h * d.zoom, view.h - m);
}
function pan(dx, dy) {
  const d = app.doc;
  d.ox = Math.round(d.ox + dx); d.oy = Math.round(d.oy + dy); d.fitted = false;
  clampPan();
  requestRender();
}
/** Zoom keeping the screen point (sx, sy) fixed; defaults to the viewport centre. */
function setZoom(z, sx = view.w / 2, sy = view.h / 2) {
  const d = app.doc;
  z = clamp(z, .01, 64);
  d.ox = Math.round(sx - (sx - d.ox) / d.zoom * z);
  d.oy = Math.round(sy - (sy - d.oy) / d.zoom * z);
  d.zoom = z; d.fitted = false;
  clampPan();
  requestRender();
  updateStatus();
}
function stepZoom(dir, sx, sy) {
  const z = app.doc.zoom;
  setZoom(dir > 0 ? ZOOMS.find(v => v > z * 1.01) || 64 : ZOOMS.findLast(v => v < z * .99) || .01, sx, sy);
}
function centerView() {
  const d = app.doc, r = app.view.rulers ? RULER : 0;
  d.ox = Math.round((view.w + r - d.w * d.zoom) / 2);
  d.oy = Math.round((view.h + r - d.h * d.zoom) / 2);
}
/** Fit the image, never above 100% unless `grow`. */
function fitView(grow = app.doc.fitted === 'grow') {
  const d = app.doc, r = app.view.rulers ? RULER : 0, m = phone.matches ? 12 : 32;
  if (!view.w) return;
  d.zoom = clamp(Math.min((view.w - r - m) / d.w, (view.h - r - m) / d.h, grow ? 64 : 1), .01, 64);
  centerView();
  d.fitted = grow ? 'grow' : true; // refitted when the window changes
  requestRender();
  updateStatus();
}
function zoomToRect(b) {
  const d = app.doc;
  d.zoom = clamp(Math.min(view.w / b.w, view.h / b.h) * .9, .01, 64);
  d.ox = Math.round(view.w / 2 - (b.x + b.w / 2) * d.zoom);
  d.oy = Math.round(view.h / 2 - (b.y + b.h / 2) * d.zoom);
  d.fitted = false;
  requestRender();
  updateStatus();
}

/* ---------- pointer input ---------- */

function initPointer() {
  const st = $('#overlay');
  let drag = null; // 'tool' | 'pan' | 'pinch'
  let last = null, space = false;

  const wrap = e => {
    const r = st.getBoundingClientRect(), d = app.doc, sx = e.clientX - r.left, sy = e.clientY - r.top;
    const x = (sx - d.ox) / d.zoom, y = (sy - d.oy) / d.zoom;
    return { x, y, px: Math.floor(x), py: Math.floor(y), sx, sy, right: last?.right ?? e.button === 2,
      ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey || constrained(), locked: !e.shiftKey, alt: e.altKey, detail: e.detail,
      pressure: e.pointerType === 'pen' && e.pressure ? e.pressure : 1 };
  };
  const cursor = ev => { st.style.cursor = drag === 'pan' ? 'grabbing' : space ? 'grab' : app.tool.cursorAt?.(ev) || app.tool.cursor || 'crosshair'; };

  /* Touch: one finger uses the tool, two fingers zoom and pan. The tool starts a
   * moment late so that the first finger of a pinch leaves no mark. */
  const fingers = new Map();
  let wait = null, pinch = null;
  const startTouch = () => {
    const { e } = wait;
    clearTimeout(wait.timer);
    wait = null; drag = 'tool'; last = { right: false };
    app.tool.down?.(wrap(e));
  };
  const grip2 = () => {
    const [a, b] = [...fingers.values()], r = st.getBoundingClientRect();
    return { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top, dist: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const touchDown = e => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) { wait = { e, timer: setTimeout(startTouch, 120) }; return; }
    if (fingers.size > 2) return;
    if (wait) { clearTimeout(wait.timer); wait = null; }
    else if (drag === 'tool') { app.tool.abort ? app.tool.abort() : app.tool.up?.(wrap(e)); view.preview = null; refreshPending(); }
    const d = app.doc, g = grip2();
    drag = 'pinch'; last = null; view.hover = null;
    pinch = { zoom: d.zoom, dist: g.dist, x: (g.x - d.ox) / d.zoom, y: (g.y - d.oy) / d.zoom };
  };
  const pinchMove = () => {
    if (fingers.size < 2) return;
    const d = app.doc, g = grip2();
    d.zoom = clamp(pinch.zoom * g.dist / pinch.dist, .01, 64);
    d.ox = Math.round(g.x - pinch.x * d.zoom); d.oy = Math.round(g.y - pinch.y * d.zoom); d.fitted = false;
    clampPan(); requestRender(); updateStatus();
  };
  // otherwise a quick stroke counts as a fling, and the browser ignores a tap made right after it
  st.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  st.addEventListener('mousedown', e => e.preventDefault()); // focus is handled below; keeps the keyboard open while typing

  st.addEventListener('pointerdown', e => {
    const touch = e.pointerType === 'touch';
    if (drag && !touch) return;
    view.touch = touch;
    if (closeSheet()) return;
    const text = $('#textInput');
    if (document.activeElement !== text) document.activeElement?.blur?.();
    else e.preventDefault();
    st.setPointerCapture(e.pointerId);
    if (touch) return touchDown(e);
    if (e.button === 1 || space) { drag = 'pan'; last = { x: e.clientX, y: e.clientY }; e.preventDefault(); }
    else {
      drag = 'tool'; last = { right: e.button === 2 };
      app.tool.down?.(wrap(e));
    }
    cursor(wrap(e));
  });
  st.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      if (wait && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 6) return;
      f.x = e.clientX; f.y = e.clientY;
      if (drag === 'pinch') return pinchMove();
      if (wait) startTouch();
    }
    if (drag === 'pan') { pan(e.clientX - last.x, e.clientY - last.y); last = { x: e.clientX, y: e.clientY }; return; }
    const ev = wrap(e);
    view.hover = ev;
    if (drag === 'tool') {
      const all = app.tool.coalesced && e.getCoalescedEvents?.() || [];
      for (const c of all.length ? all : [e]) app.tool.move?.(wrap(c));
    } else app.tool.hover?.(ev);
    cursor(ev);
    updateStatus();
    if (!app.doc.dirtyRect) drawOverlay();
  });
  const end = e => {
    if (e.pointerType === 'touch') {
      if (!fingers.delete(e.pointerId)) return;
      if (drag === 'pinch') { if (!fingers.size) drag = null; return; }
      if (wait && e.type === 'pointercancel') { clearTimeout(wait.timer); wait = null; }
      if (wait) startTouch(); // a quick tap
    }
    if (!drag) return;
    const was = drag;
    const ev = wrap(e);
    drag = null; last = null;
    if (was === 'tool') app.tool.up?.(ev);
    cursor(ev);
    requestRender();
    refreshPending();
  };
  st.addEventListener('pointerup', end);
  st.addEventListener('pointercancel', end);
  st.addEventListener('pointerleave', () => { view.hover = null; drawOverlay(); updateStatus(); });
  st.addEventListener('contextmenu', e => e.preventDefault());
  st.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const { sx, sy } = wrap(e);
      if (Math.abs(e.deltaY) < 30 && e.deltaMode === 0) setZoom(app.doc.zoom * Math.exp(-e.deltaY * .01), sx, sy); // trackpad pinch
      else stepZoom(-e.deltaY, sx, sy);
    } else {
      const k = e.deltaMode ? 30 : 1;
      e.shiftKey ? pan(-(e.deltaY || e.deltaX) * k, 0) : pan(-e.deltaX * k, -e.deltaY * k);
    }
  }, { passive: false });

  addEventListener('keydown', e => {
    if (e.code === 'Space' && !isTyping(e.target) && !$('dialog[open]')) { space = true; st.style.cursor = 'grab'; e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (e.code === 'Space') { space = false; st.style.cursor = app.tool.cursor || 'crosshair'; } });
  addEventListener('blur', () => { space = false; });
  view.busy = () => drag === 'tool';
}
