'use strict';
/* Interface building blocks: controls, dialogs, options bar, panels and tabs. */

const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d.startsWith('<') ? d : `<path d="${d}"/>`}</svg>`;
const ICONS = {
  rect: '<path stroke-dasharray="3 2.6" d="M4 5h16v14H4z"/>',
  ellipse: '<ellipse stroke-dasharray="3 2.6" cx="12" cy="12" rx="9" ry="7"/>',
  lasso: 'M8 17c-4-1-6-4-5-7 1-4 6-6 11-5s8 4 7 7-6 5-11 5c-2 0-3-1-3-2s2-2 3-1 0 4-2 7',
  wand: 'M4 20 14 10M17 3v4M15 5h4M20 11v3M18.5 12.5h3M9 4v3M7.5 5.5h3',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  moveSel: '<path stroke-dasharray="3 2.6" d="M3 4h13v11H3z"/><path d="M11 10l10 4-4.5 1.5L15 20z" fill="var(--panel)"/>',
  zoom: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6',
  pan: 'M8 13V6.5a1.5 1.5 0 0 1 3 0V11 4.5a1.5 1.5 0 0 1 3 0V11 6a1.5 1.5 0 0 1 3 0v8c0 4-2 7-6 7-3 0-4.5-2-6-5l-1.5-3c-.6-1.5 1-2.5 2-1.5z',
  bucket: 'M11 3 3.5 10.5a1.5 1.5 0 0 0 0 2L9 18a1.5 1.5 0 0 0 2 0l7.5-7.5zM5 12h12M20 14c1.5 2 2 3 2 4a2 2 0 0 1-4 0c0-1 .5-2 2-4z',
  gradient: '<path d="M4 5h16v14H4z"/><path d="M8 5v14M11 5v14M13.5 5v14M15.5 5v14M17 5v14M18.3 5v14"/>',
  brush: 'M20 3c-5 2-9 6-11 10l2.5 2.5C15.5 13 19 9 20 3zM8.5 14c-3 0-4 2-4 4 0 1-1 2-2 2 4 1.5 8 0 8.5-3.5z',
  eraser: 'M14 4 4 14a1.5 1.5 0 0 0 0 2l4 4h5l7.5-7.5a1.5 1.5 0 0 0 0-2L16 4a1.5 1.5 0 0 0-2 0zM9 9l6.5 6.5M13 20h8',
  pencil: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  picker: 'M13 6l5 5M15 8 5.5 17.5 4 20l2.5-1.5L16 9M14 5l2-2a2 2 0 0 1 4 0l1 1a2 2 0 0 1 0 4l-2 2z',
  clone: 'M9 11c0-2-2-3-2-5a5 3.5 0 0 1 10 0c0 2-2 3-2 5M5 11h14v5H5zM4 20h16',
  recolor: 'M16 3c-4 2-6 4.5-7.5 7.5l2 2C14 11 16 8 16 3zM8 11.5c-2.5 0-3 1.5-3 3 0 .8-.8 1.5-1.5 1.5 3 1 6 0 6.5-2.5M14 17a4 4 0 0 1 7-1.5M21 13v3h-3M21 19a4 4 0 0 1-7 1M14 22v-2.5h2.5',
  text: 'M5 7V4h14v3M12 4v16M9 20h6', line: 'M3 18C9 18 8 6 13 8s2 10 8 8',
  shape: '<path d="M3 11h10v10H3z"/><path d="M9 8a6 6 0 1 1 7 7"/>',
  new: 'M6 3h8l4 4v14H6zM14 3v4h4', open: 'M3 19V5h6l2 2h8v3M3 19l3-9h16l-3 9z', save: 'M4 4h13l3 3v13H4zM8 4v5h8V4M8 20v-7h8v7',
  cut: 'M6 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M18 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M7.5 16 16 3M16.5 16 8 3',
  copy: 'M8 8h12v13H8zM16 8V3H4v13h4', paste: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM8 12h8M8 16h6',
  undo: 'M8 5 3.5 9.5 8 14M4 9.5h10a6 5 0 0 1 0 10h-4', redo: 'M16 5l4.5 4.5L16 14M20 9.5H10a6 5 0 0 0 0 10h4',
  crop: 'M7 2v15h15M2 7h15v15', deselect: '<path stroke-dasharray="3 2.6" d="M4 5h16v14H4z"/><path d="m9 9 6 6M15 9l-6 6"/>',
  add: 'M12 5v14M5 12h14', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6', up: 'M12 20V5M6 11l6-6 6 6', down: 'M12 4v15M6 13l6 6 6-6',
  merge: 'M4 4h16v5H4zM12 10v6M9 13.5l3 3 3-3M4 20h16', props: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', import: 'M4 14v6h16v-6M12 3v12M8 11l4 4 4-4',
  eye: '<path d="M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/>', eyeOff: 'M3 12c5 6 13 6 18 0M6 15l-2 3M12 17v3M18 15l2 3',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18', swap: 'M7 4 3 8l4 4M3 8h14v4M17 20l4-4-4-4M21 16H7v-4', reset: 'M4 4h10v10H4zM17 10h3v10H10v-3',
  first: 'M12 19V8M7 13l5-5 5 5M5 4h14', last: 'M12 5v11M7 11l5 5 5-5M5 20h14',
};

const isTyping = t => t?.matches?.('textarea, select, input:not([type=range]):not([type=checkbox])');

/* ---------- controls ---------- */

function iconButton(name, title, onclick, attrs = {}) {
  return el('button', { type: 'button', className: 'icon', title, 'aria-label': title, html: icon(ICONS[name]), onclick, ...attrs });
}
function selectBox(options, value, onchange) {
  const s = el('select', { onchange: () => onchange?.(s.value) }, Object.entries(options).map(([k, v]) => el('option', { value: k }, v)));
  s.value = value;
  return s;
}
const field = (label, node, cls = '') => el('label', { className: 'field ' + cls }, el('span', {}, label), node);
function checkBox(label, value, onchange) {
  const i = el('input', { type: 'checkbox', checked: value, onchange: () => onchange?.(i.checked) });
  return { node: el('label', { className: 'check' }, i, label), get value() { return i.checked; }, set value(v) { i.checked = v; } };
}
/** Number box limited to [min, max]; invalid text restores the previous value. */
function numberBox({ min, max, step = 1, value, onInput, ...attrs }) {
  const fix = v => +clamp(Math.round(v / step) * step, min, max).toFixed(4);
  let cur = value;
  const i = el('input', { type: 'number', min, max, step: step < 1 ? 'any' : step, value, ...attrs,
    oninput: () => { const v = i.valueAsNumber; if (v >= min && v <= max) { cur = fix(v); onInput?.(cur); } },
    onchange: () => { const v = i.valueAsNumber; if (Number.isFinite(v)) { const n = fix(v); if (n !== cur) { cur = n; onInput?.(cur); } } i.value = cur; } });
  return { node: i, get value() { return cur; }, set value(v) { cur = fix(v); i.value = cur; } };
}
/** Range + number box. Double-click the label to reset. */
function slider({ label, min, max, step = 1, value, onInput }) {
  const def = value;
  const r = el('input', { type: 'range', min, max, step, 'aria-label': label, oninput: () => { n.value = +r.value; onInput?.(n.value); } });
  const n = numberBox({ min, max, step, value, 'aria-label': label, onInput: v => { r.value = v; onInput?.(v); } });
  r.value = value;
  const set = v => { n.value = v; r.value = v; };
  const node = el('div', { className: 'slider' }, el('span', { title: 'Double-click to reset', ondblclick: () => { set(def); onInput?.(def); } }, label), r, n.node);
  return { node, get value() { return n.value; }, set value(v) { set(v); } };
}
const formatBytes = b => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(2)} MB`;

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 4000);
}

/* ---------- dialogs ---------- */

/** buttons: [label, value, primary?]. Resolves with the value (null on Esc). */
function dialog(title, body, buttons, { side = false } = {}) {
  return new Promise(resolve => {
    let result = null;
    const head = el('h2', {}, title);
    const d = el('dialog', { className: side ? 'side' : '', onclose: () => { d.remove(); resolve(result); } },
      el('form', { method: 'dialog' }, head, el('div', { className: 'body' }, body),
        el('div', { className: 'buttons' }, buttons.map(([label, value, primary]) =>
          el('button', { type: primary ? 'submit' : 'button', className: primary ? 'primary' : '', onclick: () => { result = value; if (!primary) d.close(); } }, label)))));
    // Enter submits through the primary button's click; keep the shortcuts out
    d.addEventListener('keydown', e => e.stopPropagation());
    makeDraggable(d, head);
    document.body.append(d);
    d.showModal();
    const first = $('.body input:not([type=range]):not([type=checkbox])', d);
    if (first && !phone.matches) { first.focus(); first.select(); } else $('.primary', d)?.focus();
  });
}
function makeDraggable(d, head) {
  head.onpointerdown = e => {
    const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId);
    head.onpointermove = m => Object.assign(d.style, { margin: 0, right: 'auto', bottom: 'auto', left: clamp(m.clientX - dx, 0, innerWidth - 80) + 'px', top: clamp(m.clientY - dy, 0, innerHeight - 40) + 'px' });
    head.onpointerup = () => { head.onpointermove = null; };
  };
}
const ask = (title, text, buttons) => dialog(title, [el('p', {}, text)], buttons);

/** Linked width/height boxes. */
function sizeInputs(w, h, linked = false, onChange) {
  let ratio = w / h;
  const lock = checkBox('Maintain aspect ratio', linked, v => { if (v) ratio = W.value / H.value; });
  const W = numberBox({ min: 1, max: MAX_DIM, value: w, onInput: v => { if (lock.value) H.value = Math.max(1, Math.round(v / ratio)); changed(); } });
  const H = numberBox({ min: 1, max: MAX_DIM, value: h, onInput: v => { if (lock.value) W.value = Math.max(1, Math.round(v * ratio)); changed(); } });
  const info = el('p', { className: 'note' });
  const changed = () => { info.textContent = `New size: ${W.value} × ${H.value} px, ${formatBytes(W.value * H.value * 4)} per layer`; onChange?.(); };
  changed();
  return { nodes: [field('Width (px)', W.node), field('Height (px)', H.node), lock.node], info, W, H, changed,
    valid() { if (validSize(W.value, H.value)) return true; toast('That size is too large for a browser canvas.'); return false; } };
}

/* ---------- effect dialog with live preview ---------- */

const lastParams = {};

function effectControls(def, src, values, update) {
  return def.slice(1).map(p => {
    if (Array.isArray(p)) {
      const [key, label, min, max, d, step] = p;
      values[key] ??= d;
      return slider({ label, min, max, step, value: values[key], onInput: v => { values[key] = v; update(); } }).node;
    }
    if (p.type === 'select') { values[p.key] ??= p.def; return field(p.label, selectBox(p.options, values[p.key], v => { values[p.key] = v; update(); })); }
    if (p.type === 'check') { values[p.key] ??= p.def; return checkBox(p.label, values[p.key], v => { values[p.key] = v; update(); }).node; }
    if (p.type === 'histogram') return histogramView(src);
    if (p.type === 'curves') return curvesEditor(values, update);
  });
}

function histogramView(img) {
  const H = [0, 1, 2].map(() => new Float64Array(256)), s = img.data;
  for (let i = 0; i < s.length; i += 4) if (s[i + 3]) { H[0][s[i]]++; H[1][s[i + 1]]++; H[2][s[i + 2]]++; }
  const c = el('canvas', { width: 256, height: 90, className: 'histogram' }), g = c.getContext('2d');
  const sorted = H.flatMap(a => [...a]).sort((a, b) => b - a), top = sorted[6] || 1; // ignore a few extreme spikes
  g.globalCompositeOperation = 'lighter';
  ['#d22', '#2b2', '#24e'].forEach((col, k) => { g.fillStyle = col; H[k].forEach((v, x) => g.fillRect(x, 90, 1, -Math.min(1, Math.sqrt(v / top)) * 88)); });
  return c;
}

/** Monotone cubic interpolation through sorted points, as a 256-entry table. */
function curveLut(pts) {
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  for (let i = 0; i < n - 1; i++) {
    if (!d[i]) { m[i] = m[i + 1] = 0; continue; }
    const s = Math.hypot(m[i] / d[i], m[i + 1] / d[i]);
    if (s > 3) { m[i] *= 3 / s; m[i + 1] *= 3 / s; }
  }
  return Array.from({ length: 256 }, (_, x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, u = t * t, v = u * t;
    return clamp(Math.round((2 * v - 3 * u + 1) * pts[i][1] + (v - 2 * u + t) * h * m[i] + (3 * u - 2 * v) * pts[i + 1][1] + (v - u) * h * m[i + 1]), 0, 255);
  });
}
function curvesEditor(values, update) {
  const S = 256, line = () => [[0, 0], [255, 255]];
  const st = values.curvePoints ??= { mode: 'lum', lum: [line()], rgb: [line(), line(), line()] };
  let ch = 0, grab = -1;
  const c = el('canvas', { width: S, height: S, className: 'curves' }), g = c.getContext('2d'), pts = () => st[st.mode][st.mode === 'rgb' ? ch : 0];
  const chan = selectBox({ 0: 'Red', 1: 'Green', 2: 'Blue' }, 0, v => { ch = +v; draw(); });
  const publish = () => { values.curves = { mode: st.mode, luts: st[st.mode].map(curveLut) }; };
  function draw() {
    g.clearRect(0, 0, S, S);
    g.strokeStyle = 'rgba(128,128,128,.35)'; g.lineWidth = 1; g.beginPath();
    for (let i = 1; i < 4; i++) { g.moveTo(i * 64 + .5, 0); g.lineTo(i * 64 + .5, S); g.moveTo(0, i * 64 + .5); g.lineTo(S, i * 64 + .5); }
    g.moveTo(0, S); g.lineTo(S, 0); g.stroke();
    st[st.mode].forEach((p, k) => {
      const col = st.mode === 'rgb' ? ['#e44', '#3b3', '#47f'][k] : getComputedStyle(document.documentElement).getPropertyValue('--text');
      g.strokeStyle = g.fillStyle = col; g.lineWidth = 1.5; g.globalAlpha = st.mode === 'rgb' && k !== ch ? .4 : 1;
      g.beginPath(); curveLut(p).forEach((y, x) => g.lineTo(x + .5, 255 - y + .5)); g.stroke();
      if (p === pts()) for (const [x, y] of p) { g.beginPath(); g.arc(x, 255 - y, 4, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    });
    chan.hidden = st.mode !== 'rgb';
  }
  const pos = e => { const r = c.getBoundingClientRect(); return [clamp(Math.round((e.clientX - r.left) * S / r.width), 0, 255), clamp(255 - Math.round((e.clientY - r.top) * S / r.height), 0, 255)]; };
  c.oncontextmenu = e => e.preventDefault();
  c.onpointerdown = e => {
    const [x, y] = pos(e), p = pts();
    c.setPointerCapture(e.pointerId);
    grab = p.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < 12);
    if (e.button === 2) { if (grab > 0 && grab < p.length - 1) p.splice(grab, 1); grab = -1; }
    else if (grab < 0) {
      grab = p.findIndex(q => q[0] >= x);
      if (grab <= 0 || p[grab][0] === x) { grab = -1; return; }
      p.splice(grab, 0, [x, y]);
    }
    changed();
  };
  c.onpointermove = e => {
    if (grab < 0) return;
    const [x, y] = pos(e), p = pts();
    p[grab] = [clamp(x, grab ? p[grab - 1][0] + 1 : 0, grab < p.length - 1 ? p[grab + 1][0] - 1 : 255), y];
    changed();
  };
  c.onpointerup = () => { grab = -1; };
  const changed = () => { publish(); draw(); update(); };
  const mode = selectBox({ lum: 'Luminosity', rgb: 'RGB' }, st.mode, v => { st.mode = v; changed(); });
  const reset = el('button', { type: 'button', onclick: () => { st.lum = [line()]; st.rgb = [line(), line(), line()]; changed(); } }, 'Reset');
  publish(); draw();
  return el('div', { className: 'curvesBox' }, el('div', { className: 'row' }, mode, chan, reset), c, el('p', { className: 'note' }, 'Click to add a point, right-click a point to remove it.'));
}

/** Blend an effect result into the layer, honouring the selection. */
function applyEffectResult(d, base, data) {
  const res = drawnCanvas(d.w, d.h, g => g.putImageData(new ImageData(data, d.w, d.h), 0, 0)), out = d.layer.canvas.g;
  out.clearRect(0, 0, d.w, d.h);
  if (!d.sel) out.drawImage(res, 0, 0);
  else {
    // base * (1 - mask) + result * mask
    out.drawImage(base, 0, 0);
    out.globalCompositeOperation = 'destination-out'; out.drawImage(d.sel.mask, 0, 0);
    res.g.globalCompositeOperation = 'destination-in'; res.g.drawImage(d.sel.mask, 0, 0);
    out.globalCompositeOperation = 'lighter'; out.drawImage(res, 0, 0);
    out.globalCompositeOperation = 'source-over';
  }
  d.touch();
}

let lastEffect = null, effectBusy = false;
async function runEffect(id, repeat = false) {
  finishTool();
  const d = app.doc, def = EFFECT_BY_ID[id];
  if (effectBusy) return;
  if (!d.layer.visible) return toast('The active layer is hidden. Show it to apply effects to it.');
  effectBusy = true;
  const base = d.layer.canvas, src = pixelsOf(base), values = structuredClone(lastParams[id] || {}), interactive = def.length > 1 && !repeat;
  const env = { b: d.sel ? d.sel.bounds : d.rect, primary: app.primary, secondary: app.secondary };
  d.edit();
  const busy = el('div', { className: 'progress' }, el('i'));
  let running = null, again = false, failed = null, closed = false;
  const update = () => {
    if (running) { again = true; return; }
    busy.classList.add('on');
    running = (async () => {
      do {
        again = false;
        try { const data = await fxRunner.run(id, structuredClone(values), src, env); if (!closed) applyEffectResult(d, base, data); failed = null; }
        catch (e) { failed = e; if (e.name === 'AbortError') again = false; }
      } while (again);
      running = null;
      busy.classList.remove('on');
    })();
  };
  document.body.classList.add('locked'); // nothing else may touch the document meanwhile
  try {
    let ok = true;
    if (interactive) {
      const controls = effectControls(def, src, values, update);
      update();
      ok = await dialog(def[0], [...controls, busy], [['OK', true, true], ['Cancel', null]], { side: true });
    } else update();
    if (ok) { if (running) { $('#busy').hidden = false; await running; } }
    else { closed = true; fxRunner.abort(); await running; }
    if (!ok || failed) {
      d.revert();
      if (failed && ok) toast(`${def[0]} failed: ${failed.message}`);
      return;
    }
    lastParams[id] = values; lastEffect = id;
    d.commit(def[0]);
  } finally {
    $('#busy').hidden = true;
    document.body.classList.remove('locked');
    effectBusy = false;
  }
}

/* ---------- toolbox and options bar ---------- */

const TOOLBOX = [
  ['rect', 'S'], ['move', 'M'], ['lasso', 'S'], ['moveSel', 'M'], ['ellipse', 'S'], ['zoom', 'Z'], ['wand', 'S'], ['pan', 'H'],
  ['bucket', 'F'], ['gradient', 'G'], ['brush', 'B'], ['eraser', 'E'], ['pencil', 'P'], ['picker', 'K'], ['clone', 'L'], ['recolor', 'R'],
  ['text', 'T'], ['line', 'O'], ['shape', 'O'],
];
const HINTS = {
  rect: 'Drag to select. Shift: square. Ctrl: add. Alt or right-drag: subtract.', ellipse: 'Drag to select. Shift: circle. Ctrl: add. Alt or right-drag: subtract.',
  lasso: 'Draw around an area. Ctrl: add. Alt or right-drag: subtract.', wand: 'Click to select similar colors. Shift: whole image. Ctrl: add. Alt or right-click: subtract.',
  move: 'Drag to move, handles to resize or rotate. Shift: keep proportions. Ctrl+drag: leave a copy. Enter: apply. Esc: cancel.',
  moveSel: 'Move, resize or rotate the selection outline only. Enter: apply. Esc: cancel.', zoom: 'Click to zoom in, right-click to zoom out, drag to zoom to an area.', pan: 'Drag to scroll. With any other tool, hold Space or the middle button.',
  bucket: 'Click to fill. Shift: fill everywhere. Right-click: use the secondary color.', gradient: 'Drag to draw, then adjust the end points. Shift: 15° steps. Enter: apply. Esc: cancel.',
  brush: 'Drag to paint. Right-drag: use the secondary color. [ and ]: brush size.', eraser: 'Drag to erase. [ and ]: brush size.', pencil: 'Drag to draw single pixels. Right-drag: use the secondary color.',
  picker: 'Click to pick the primary color, right-click for the secondary.', clone: 'Ctrl+click to set the source, then paint.', recolor: 'Paint over a color to replace it, keeping shading.',
  text: 'Click and type. Drag the square handle to move. Ctrl+Enter: apply. Esc: cancel.', line: 'Draw a line, then drag the middle points to bend it. Shift: 15° steps. Enter: apply. Esc: cancel.',
  shape: 'Drag to draw, then move, resize or rotate. Shift: keep proportions. Enter: apply. Esc: cancel.',
};
const FONTS = ['Arial', 'Arial Black', 'Bahnschrift', 'Calibri', 'Cambria', 'Comic Sans MS', 'Consolas', 'Courier New', 'DejaVu Sans', 'Georgia', 'Helvetica Neue', 'Impact', 'Liberation Sans', 'Lucida Console', 'Menlo', 'Noto Sans', 'Palatino Linotype', 'Roboto', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Ubuntu', 'Verdana'];

const num = (key, label, min, max) => () => field(label, numberBox({ min, max, value: app.opts[key], onInput: v => setOpt(key, v) }).node);
const sel = (key, label, options) => () => field(label, selectBox(options, app.opts[key], v => { setOpt(key, v); renderOptions(); }));
const chk = (key, label) => () => checkBox(label, app.opts[key], v => setOpt(key, v)).node;
const sld = (key, label, min, max) => () => slider({ label, min, max, value: app.opts[key], onInput: v => setOpt(key, v) }).node;

const SIZE = sld('size', 'Size', 1, 300), HARD = sld('hardness', 'Hardness', 0, 100), AA = chk('aa', 'Antialiasing'), TOL = sld('tolerance', 'Tolerance', 0, 100);
const FILL = sel('fill', 'Fill', FILLS), DASH = sel('dash', 'Style', { solid: 'Solid', dash: 'Dashed', dot: 'Dotted', dashdot: 'Dash-dot' });
const SELMODE = sel('selMode', 'Mode', { replace: 'Replace', add: 'Add (union)', subtract: 'Subtract', intersect: 'Intersect', invert: 'Invert (xor)' });
const SAMPLE = () => field('Sampling', selectBox({ layer: 'Layer', image: 'Image' }, app.opts.sampleAll ? 'image' : 'layer', v => setOpt('sampleAll', v === 'image')));
const FLOOD = () => field('Flood mode', selectBox({ local: 'Contiguous', global: 'Global' }, app.opts.contiguous ? 'local' : 'global', v => setOpt('contiguous', v === 'local')));
const SELSHAPE = () => app.opts.selShape === 'normal' ? [SELSH()] : [SELSH(), num('selW', 'W', 1, MAX_DIM)(), num('selH', 'H', 1, MAX_DIM)()];
const SELSH = sel('selShape', 'Constraint', { normal: 'None', ratio: 'Fixed ratio', size: 'Fixed size' });
const RESAMPLE = sel('resample', 'Resampling', { smooth: 'Smooth', nearest: 'Nearest neighbor' });
const CAPS = { none: 'Flat', arrow: 'Arrow', round: 'Round' };

/* Touch replacements for modifier keys, hidden when there is no touch screen. */
const touchLock = label => Object.assign(() => { const c = checkBox(label, app.opts.constrain, v => setOpt('constrain', v)).node; c.classList.add('touchOnly'); return c; }, { constrain: true });
const PROPORTIONS = touchLock('Keep proportions'), STEPS = touchLock('15° steps');
const CLONE_SOURCE = () => el('button', { type: 'button', className: 'touchOnly', onclick: () => { TOOLS.clone.arm = true; toast('Tap the place to clone from.'); } }, 'Set source');

const TOOL_OPTIONS = {
  rect: [SELMODE, SELSHAPE], ellipse: [SELMODE, SELSHAPE, AA], lasso: [SELMODE, AA], wand: [SELMODE, FLOOD, TOL, SAMPLE],
  move: [PROPORTIONS, RESAMPLE], moveSel: [PROPORTIONS], zoom: [], pan: [], bucket: [FILL, FLOOD, TOL, SAMPLE],
  gradient: [sel('gradient', 'Type', { linear: 'Linear', reflected: 'Linear (reflected)', diamond: 'Diamond', radial: 'Radial', conical: 'Conical' }), sel('gradMode', 'Mode', { color: 'Color', alpha: 'Transparency' }), STEPS],
  brush: [SIZE, HARD, FILL, AA], eraser: [SIZE, HARD, AA], pencil: [],
  picker: [SAMPLE, sel('pickSize', 'Area', { 1: 'Single pixel', 3: '3 × 3', 5: '5 × 5', 11: '11 × 11', 31: '31 × 31' }), sel('pickThen', 'After click', { stay: 'Stay on this tool', return: 'Return to previous tool' })],
  clone: [CLONE_SOURCE, SIZE, HARD, AA], recolor: [SIZE, HARD, TOL, sel('recolorFrom', 'Replace', { click: 'Color under first click', other: 'Other active color' }), AA],
  text: [() => field('Font', el('input', { type: 'text', value: app.opts.font, 'list': 'fontList', onchange: e => setOpt('font', e.target.value.trim() || 'Arial') })),
    num('fontSize', 'Size', 1, 2000), chk('bold', 'Bold'), chk('italic', 'Italic'), chk('underline', 'Underline'), chk('strike', 'Strikeout'), sel('align', 'Align', { left: 'Left', center: 'Center', right: 'Right' }), FILL],
  line: [SIZE, DASH, sel('curve', 'Curve', { spline: 'Spline', bezier: 'Bézier' }), sel('capStart', 'Start', CAPS), sel('capEnd', 'End', CAPS), STEPS],
  shape: [() => field('Shape', selectBox(Object.fromEntries(Object.entries(SHAPES).map(([k, v]) => [k, v[0]])), app.opts.shape, v => setOpt('shape', v))),
    sel('shapeDraw', 'Draw', { outline: 'Outline', fill: 'Filled', both: 'Filled with outline' }), PROPORTIONS, SIZE, DASH, FILL],
};

function setOpt(key, v) {
  app.opts[key] = key === 'pickSize' ? +v : v;
  store.set('opts', app.opts);
  app.tool.pending && app.tool.refresh?.();
  drawOverlay();
}
const toolId = () => Object.keys(TOOLS).find(k => TOOLS[k] === app.tool);

function buildToolbox() {
  $('#tools').append(...TOOLBOX.map(([id, key]) => iconButton(id, `${TOOLS[id].label} (${key})`, () => setTool(id), { 'data-tool': id })));
  $('#fontList').append(...FONTS.map(f => el('option', { value: f })));
}
function toolChanged() {
  const id = toolId();
  for (const b of $('#tools').children) b.setAttribute('aria-pressed', b.dataset.tool === id);
  $('#overlay').style.cursor = app.tool.cursor || 'crosshair';
  $(`#tools [data-tool=${id}]`).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('#hint').textContent = HINTS[id];
  renderOptions();
}
function renderOptions() {
  $('#options').replaceChildren(el('strong', {}, app.tool.label), ...TOOL_OPTIONS[toolId()].flatMap(f => f()));
}
function refreshPending() {
  $('#pending').hidden = !app.tool?.pending;
}

/* ---------- colors ---------- */

let activeColor = 'primary';
const hsv = { h: 0, s: 0, v: 0 }; // kept apart so hue survives black and grays
const colorUi = {};
const PALETTE = ['000000', '262626', '404040', '606060', '808080', '9A9A9A', 'B5B5B5', 'D0D0D0', 'E8E8E8', 'FFFFFF',
  ...[[100, 100], [100, 55], [40, 100]].flatMap(([s, v]) => [0, 25, 45, 60, 100, 160, 185, 215, 270, 315].map(h => toHex({ ...hsv2rgb(h, s, v), a: 255 })))];
let userColors = store.get('palette', []);

function buildColors() {
  const S = 168, R = S / 2, wheel = $('#wheel'), img = new ImageData(S, S);
  wheel.width = wheel.height = S;
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const u = x + .5 - R, v = y + .5 - R, r = Math.hypot(u, v) / (R - 2), c = hsv2rgb((Math.atan2(-v, u) * 180 / Math.PI + 360) % 360, Math.min(1, r) * 100, 100);
    img.data.set([c.r, c.g, c.b, clamp((1 - r) * (R - 2) + 1, 0, 1) * 255], i);
  }
  colorUi.wheel = { g: wheel.getContext('2d'), img, S, R };
  const pickAt = e => {
    const b = wheel.getBoundingClientRect(), u = (e.clientX - b.left) / b.width * S - R, v = (e.clientY - b.top) / b.height * S - R;
    hsv.h = (Math.atan2(-v, u) * 180 / Math.PI + 360) % 360; hsv.s = Math.min(1, Math.hypot(u, v) / (R - 2)) * 100;
    if (hsv.v < 1) hsv.v = 100;
    fromHsv();
  };
  wheel.onpointerdown = e => { wheel.setPointerCapture(e.pointerId); pickAt(e); wheel.onpointermove = pickAt; };
  wheel.onpointerup = () => { wheel.onpointermove = null; };

  const rgb = k => slider({ label: k.toUpperCase(), min: 0, max: 255, value: 0, onInput: v => setColor(activeColor, { ...app[activeColor], [k]: v }) });
  const h = (k, label, max) => slider({ label, min: 0, max, value: 0, onInput: v => { hsv[k] = v; fromHsv(); } });
  colorUi.sliders = { r: rgb('r'), g: rgb('g'), b: rgb('b'), h: h('h', 'H', 360), s: h('s', 'S', 100), v: h('v', 'V', 100), a: rgb('a') };
  colorUi.hex = el('input', { type: 'text', maxLength: 9, spellcheck: false, 'aria-label': 'Hex color', onchange: e => { const c = fromHex(e.target.value); c ? setColor(activeColor, c) : refreshColors(); } });
  $('#colorSliders').append(field('Hex', colorUi.hex), ...Object.values(colorUi.sliders).map(s => s.node));
  for (const k of ['primary', 'secondary']) $('#' + k).onclick = () => { activeColor = k; syncHsv(); refreshColors(); };
  $('#colorActions').append(iconButton('swap', 'Swap colors (X)', swapColors), iconButton('reset', 'Black and white (D)', resetColors),
    iconButton('add', 'Add the color to the palette', () => { const c = toHex(app[activeColor]); userColors = [c, ...userColors.filter(x => x !== c)].slice(0, 10); store.set('palette', userColors); buildPalette(); }));
  buildPalette();
  syncHsv();
  refreshColors();
}
function buildPalette() {
  $('#palette').replaceChildren(...[...PALETTE, ...userColors].map(h => {
    const c = fromHex(h), use = k => setColor(k, c);
    return el('button', { type: 'button', title: `#${h} (right-click: other color)`, 'aria-label': '#' + h, style: `--c:${css(c)}`, onclick: () => use(activeColor), oncontextmenu: e => { e.preventDefault(); use(activeColor === 'primary' ? 'secondary' : 'primary'); } });
  }));
}
const syncHsv = () => { const n = rgb2hsv(app[activeColor]); if (n.v) { if (n.s) hsv.h = n.h; hsv.s = n.s; } hsv.v = n.v; };
const fromHsv = () => setColor(activeColor, { ...hsv2rgb(hsv.h, hsv.s, hsv.v), a: app[activeColor].a }, true);

function setColor(which, c, keepHsv = false) {
  app[which] = c;
  if (which === activeColor && !keepHsv) syncHsv();
  refreshColors();
  store.set('colors', [app.primary, app.secondary]);
  if (app.tool?.pending) app.tool.refresh?.();
}
function swapColors() {
  [app.primary, app.secondary] = [app.secondary, app.primary];
  setColor(activeColor, app[activeColor]);
}
function resetColors() {
  app.secondary = { r: 255, g: 255, b: 255, a: 255 };
  app.primary = { r: 0, g: 0, b: 0, a: 255 };
  setColor(activeColor, app[activeColor]);
}
function refreshColors() {
  const c = app[activeColor], { g, img, R } = colorUi.wheel;
  for (const k of ['primary', 'secondary']) { const b = $('#' + k); b.style.setProperty('--c', css(app[k])); b.setAttribute('aria-pressed', k === activeColor); }
  $('#sheets i').style.setProperty('--c', css(app.primary));
  for (const k in colorUi.sliders) colorUi.sliders[k].value = Math.round(k in c ? c[k] : hsv[k]);
  if (document.activeElement !== colorUi.hex) colorUi.hex.value = toHex(c); else setTimeout(() => { colorUi.hex.value = toHex(app[activeColor]); });
  g.putImageData(img, 0, 0);
  const a = hsv.h * Math.PI / 180, r = hsv.s / 100 * (R - 2);
  g.beginPath(); g.arc(R + Math.cos(a) * r, R - Math.sin(a) * r, 5, 0, 7);
  g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
}

/* ---------- phone layout: panels open one at a time over the canvas ---------- */

function setSheet(name) {
  const side = $('#side');
  name ? side.dataset.sheet = name : delete side.dataset.sheet;
  for (const b of $('#sheets').children) b.setAttribute('aria-pressed', b.dataset.sheet === name);
}
/** Returns true when a sheet was open. */
function closeSheet() {
  if (!phone.matches || !$('#side').dataset.sheet) return false;
  setSheet(null);
  return true;
}
function initPhone() {
  for (const b of $('#sheets').children) b.onclick = () => setSheet($('#side').dataset.sheet === b.dataset.sheet ? null : b.dataset.sheet);
  const text = $('#textInput'), vv = window.visualViewport;
  // leave room for the drawing while the on-screen keyboard is up
  text.addEventListener('focus', () => document.body.classList.add('typing'));
  text.addEventListener('blur', () => { document.body.classList.remove('typing'); if (phone.matches) view.win = null; });
  // iOS overlays the keyboard instead of resizing the page
  const fit = () => { document.body.style.height = phone.matches && vv.height < innerHeight - 1 && vv.scale < 1.01 ? vv.height + 'px' : ''; if (phone.matches) scrollTo(0, 0); };
  vv?.addEventListener('resize', fit);
  phone.addEventListener('change', () => { setSheet(null); applyView(); });
}

/* ---------- documents, history and layers panels ---------- */

function thumb(canvas, max) {
  const k = Math.min(max / canvas.width, max * .75 / canvas.height), w = Math.max(1, Math.round(canvas.width * k)), h = Math.max(1, Math.round(canvas.height * k));
  const c = el('canvas', { width: w, height: h, className: 'thumb' }), g = c.getContext('2d');
  g.imageSmoothingQuality = 'medium';
  g.drawImage(canvas, 0, 0, w, h);
  return c;
}

let refreshQueued = false;
function docChanged() {
  if (refreshQueued) return;
  refreshQueued = true;
  requestAnimationFrame(() => { refreshQueued = false; refreshTabs(); refreshHistory(); refreshLayers(); updateStatus(); });
}

function refreshTabs() {
  $('#tabs').replaceChildren(...app.docs.map(d => el('div', { className: 'tab' + (d === app.doc ? ' on' : ''), title: `${d.name} (${d.w} × ${d.h})`, onauxclick: e => e.button === 1 && closeDoc(d) },
    el('button', { type: 'button', className: 'pick', onclick: () => switchDoc(d) }, thumb(d.comp, 28), el('span', {}, (d.modified ? '• ' : '') + d.name)),
    iconButton('close', 'Close image', () => closeDoc(d)))));
  document.title = `${app.doc.modified ? '• ' : ''}${app.doc.name} - html_paint`;
}
function refreshHistory() {
  const d = app.doc, list = $('#history');
  list.replaceChildren(...d.hist.map((h, i) => el('li', {}, el('button', { type: 'button', className: i === d.hidx ? 'on' : i > d.hidx ? 'undone' : '', onclick: () => { finishTool(); d.goto(i); fixView(); } }, h.label))));
  const on = $('.on', list);
  if (on) list.scrollTop = clamp(list.scrollTop, on.offsetTop + on.offsetHeight - list.clientHeight, on.offsetTop);
}

let layerThumbs = new WeakMap();
function refreshLayers() {
  const d = app.doc, list = $('#layers');
  list.replaceChildren(...d.layers.map((l, i) => {
    let t = layerThumbs.get(l.canvas);
    // a canvas under edit keeps changing: only cache committed ones
    if (!t || app.tool.pending) { t = thumb(l.canvas, 44); if (!app.tool.pending) layerThumbs.set(l.canvas, t); }
    const row = el('li', { className: (i === d.active ? 'on' : '') + (l.visible ? '' : ' off'), draggable: 'true',
      onclick: () => { if (i !== d.active) { finishTool(); d.setActive(i); } }, ondblclick: () => runCmd('layerProps'),
      ondragstart: e => { e.dataTransfer.setData('text/x-layer', i); e.dataTransfer.effectAllowed = 'move'; },
      ondragover: e => { if (e.dataTransfer.types.includes('text/x-layer')) { e.preventDefault(); row.classList.add('drop'); } },
      ondragleave: () => row.classList.remove('drop'),
      ondrop: e => { const from = e.dataTransfer.getData('text/x-layer'); if (from !== '') { e.preventDefault(); moveLayer(+from, i); } } },
      iconButton(l.visible ? 'eye' : 'eyeOff', l.visible ? 'Hide layer' : 'Show layer', e => { e.stopPropagation(); finishTool(); d.layers[i].visible = !l.visible; d.commit(l.visible ? 'Show Layer' : 'Hide Layer'); }, { ondblclick: e => e.stopPropagation() }),
      t, el('button', { type: 'button', className: 'name' }, el('span', {}, l.name),
        l.opacity < 1 || l.blend !== 'source-over' ? el('small', {}, [l.blend !== 'source-over' && BLEND_MODES[l.blend], l.opacity < 1 && `${Math.round(l.opacity * 100)}%`].filter(Boolean).join(', ')) : null));
    return row;
  }).reverse());
  layerUi.opacity.value = Math.round(d.layer.opacity * 100);
  layerUi.blend.value = d.layer.blend;
}

const layerUi = {};
function buildLayerPanel() {
  layerUi.blend = selectBox(BLEND_MODES, 'source-over', v => { finishTool(); app.doc.layer.blend = v; app.doc.commit('Layer Blend Mode'); });
  layerUi.opacity = slider({ label: 'Opacity', min: 0, max: 100, value: 100, onInput: v => { finishTool(); app.doc.layer.opacity = v / 100; app.doc.touch(); } });
  layerUi.opacity.node.addEventListener('change', () => { const d = app.doc; if (d.hist[d.hidx].state.layers[d.active].opacity !== d.layer.opacity) d.commit('Layer Opacity'); });
  $('#layerControls').append(field('Blend', layerUi.blend), layerUi.opacity.node);
  const b = (ic, cmd) => iconButton(ic, COMMANDS[cmd].label.replace('…', ''), () => runCmd(cmd));
  $('#layerButtons').append(b('add', 'addLayer'), b('trash', 'deleteLayer'), b('copy', 'dupLayer'), b('merge', 'mergeDown'), b('up', 'layerUp'), b('down', 'layerDown'), b('import', 'importLayers'), b('props', 'layerProps'));
  $('#historyButtons').append(b('undo', 'undo'), b('redo', 'redo'));
}

function updateStatus() {
  const d = app.doc, h = view.hover;
  if (!d) return;
  $('#stSize').textContent = `${d.w} × ${d.h}`;
  $('#stSel').textContent = d.sel ? `Selection ${d.sel.bounds.w} × ${d.sel.bounds.h} at ${d.sel.bounds.x}, ${d.sel.bounds.y}` : '';
  $('#stPos').textContent = h ? `${h.px}, ${h.py}` : '';
  $('#zoomValue').textContent = `${d.zoom < .1 ? (d.zoom * 100).toFixed(1) : Math.round(d.zoom * 100)}%`;
  $('#zoomRange').value = Math.log2(d.zoom);
}
