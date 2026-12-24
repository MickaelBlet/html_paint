'use strict';
/* Commands, menus, keyboard shortcuts and startup. */

/* ---------- documents ---------- */

function addDoc(doc, label) {
  doc.commit(label);
  doc.saved = doc.hist[0];
  const i = app.docs.findIndex(d => d.pristine); // replace the untouched start-up image
  i >= 0 ? app.docs.splice(i, 1, doc) : app.docs.push(doc);
  app.doc = null;
  switchDoc(doc);
}
function switchDoc(doc) {
  if (app.doc === doc) return;
  if (app.doc) finishTool();
  app.doc = doc;
  view.hover = null;
  if (!doc.placed) { doc.placed = true; doc.fitted = true; }
  if (doc.fitted) fitView();
  doc.touch();
  doc.recomposite();
  docChanged();
}
function blankDoc(w, h, fill) {
  const d = new Doc('Untitled', w, h);
  d.addLayer('Background', drawnCanvas(w, h, g => { if (fill) { g.fillStyle = fill; g.fillRect(0, 0, w, h); } }));
  addDoc(d, 'New Image');
  return d;
}
async function closeDoc(d) {
  if (app.doc === d) finishTool();
  if (d.modified) {
    switchDoc(d);
    const a = await ask('Unsaved changes', `Save the changes to “${d.name}” before closing?`, [['Save', 'save', true], ['Don’t save', 'drop'], ['Cancel', null]]);
    if (!a) return;
    if (a === 'save') { await save(); if (d.modified) return; }
  }
  const i = app.docs.indexOf(d);
  app.docs.splice(i, 1);
  if (!app.docs.length) blankDoc(800, 600, '#fff').pristine = true;
  else if (app.doc === d) { app.doc = null; switchDoc(app.docs[Math.max(0, i - 1)]); }
  docChanged();
}

/** After the image size changed: refit if it was fitted, else keep it reachable. */
function fixView() {
  const d = app.doc;
  if (d.fitted) fitView(); else clampPan();
  requestRender();
}

/* ---------- image operations ---------- */

function mapped(w, h, setup) {
  const d = app.doc;
  d.remap(w, h, c => drawnCanvas(w, h, g => { setup(g); g.drawImage(c, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); }));
}
const flips = {
  h: (w, h) => g => g.setTransform(-1, 0, 0, 1, w, 0), v: (w, h) => g => g.setTransform(1, 0, 0, -1, 0, h),
  180: (w, h) => g => g.setTransform(-1, 0, 0, -1, w, h), cw: (w, h) => g => g.setTransform(0, 1, -1, 0, h, 0), ccw: (w, h) => g => g.setTransform(0, -1, 1, 0, 0, w),
};
function transformImage(kind, label) {
  const d = app.doc, swap = kind === 'cw' || kind === 'ccw';
  mapped(swap ? d.h : d.w, swap ? d.w : d.h, flips[kind](d.w, d.h));
  d.commit(label);
  fixView();
}
function transformLayer(kind, label) {
  const d = app.doc, src = d.layer.canvas;
  d.layer.canvas = drawnCanvas(d.w, d.h, g => { flips[kind](d.w, d.h)(g); g.drawImage(src, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); });
  d.commit(label);
}
function cropToSelection() {
  const d = app.doc, s = d.sel;
  if (!s) return;
  for (const l of d.layers) {
    l.canvas = cropCanvas(l.canvas, s.bounds);
    l.canvas.g.globalCompositeOperation = 'destination-in';
    l.canvas.g.drawImage(s.mask, -s.bounds.x, -s.bounds.y);
    l.canvas.g.globalCompositeOperation = 'source-over';
  }
  d.sel = null; d.w = s.bounds.w; d.h = s.bounds.h;
  d.commit('Crop to Selection');
  fixView();
}
function eraseSelection(label = 'Erase Selection') {
  const d = app.doc;
  if (!canPaint()) return;
  const g = d.edit().g;
  if (d.sel) { g.globalCompositeOperation = 'destination-out'; g.drawImage(d.sel.mask, 0, 0); g.globalCompositeOperation = 'source-over'; }
  else g.clearRect(0, 0, d.w, d.h);
  d.sel = null;
  d.commit(label);
}
function fillSelection(which) {
  const d = app.doc, base = d.layer.canvas;
  if (!canPaint()) return;
  paintClipped(d, d.edit(), base, g => { g.fillStyle = css(app[which]); g.fillRect(0, 0, d.w, d.h); });
  d.commit('Fill Selection');
}
const fullMask = d => drawnCanvas(d.w, d.h, g => g.fillRect(0, 0, d.w, d.h));

async function newImageDialog() {
  const c = app.clip?.canvas, s = sizeInputs(c?.width || 800, c?.height || 600);
  const bg = selectBox({ white: 'White', none: 'Transparent', secondary: 'Secondary color' }, store.get('newBg', 'white'));
  if (!await dialog('New Image', [...s.nodes, field('Background', bg), s.info], [['Create', true, true], ['Cancel', null]]) || !s.valid()) return;
  store.set('newBg', bg.value);
  blankDoc(s.W.value, s.H.value, { white: '#fff', secondary: css(app.secondary) }[bg.value]);
}
async function resizeDialog() {
  const d = app.doc;
  let pct = null; // assigned below, but sizeInputs reports the initial size right away
  const s = sizeInputs(d.w, d.h, true, () => { if (pct && document.activeElement !== pct.node) pct.value = clamp(s.W.value / d.w * 100, 1, 1000); });
  pct = numberBox({ min: 1, max: 1000, value: 100, onInput: v => { s.W.value = Math.max(1, Math.round(d.w * v / 100)); s.H.value = Math.max(1, Math.round(d.h * v / 100)); s.changed(); } });
  const q = selectBox({ high: 'Best quality', low: 'Bilinear', nearest: 'Nearest neighbor' }, 'high');
  if (!await dialog('Resize Image', [...s.nodes, field('Percentage', pct.node), field('Resampling', q), s.info], [['Resize', true, true], ['Cancel', null]]) || !s.valid()) return;
  const w = s.W.value, h = s.H.value;
  if (w === d.w && h === d.h) return;
  mapped(w, h, g => { g.imageSmoothingEnabled = q.value !== 'nearest'; g.imageSmoothingQuality = q.value === 'high' ? 'high' : 'low'; g.scale(w / d.w, h / d.h); });
  d.commit('Resize Image');
  fixView();
}
async function canvasSizeDialog() {
  const d = app.doc, s = sizeInputs(d.w, d.h);
  let ax = .5, ay = .5;
  const grid = el('div', { className: 'anchor', role: 'group', 'aria-label': 'Anchor' }, [0, .5, 1].flatMap(y => [0, .5, 1].map(x =>
    el('button', { type: 'button', title: `Anchor: ${['top', 'middle', 'bottom'][y * 2]} ${['left', 'center', 'right'][x * 2]}`, 'aria-pressed': String(x === .5 && y === .5),
      onclick: e => { ax = x; ay = y; for (const b of grid.children) b.setAttribute('aria-pressed', b === e.currentTarget); } }))));
  const fill = checkBox('Fill new area of the bottom layer with the secondary color', store.get('canvasFill', false));
  if (!await dialog('Canvas Size', [...s.nodes, el('div', { className: 'field' }, el('span', {}, 'Anchor'), grid), fill.node, s.info], [['Apply', true, true], ['Cancel', null]]) || !s.valid()) return;
  store.set('canvasFill', fill.value);
  const w = s.W.value, h = s.H.value;
  if (w === d.w && h === d.h) return;
  d.resizeCanvas(w, h, Math.round((w - d.w) * ax), Math.round((h - d.h) * ay), fill.value && css(app.secondary));
  d.commit('Canvas Size');
  fixView();
}

/* ---------- layer operations ---------- */

function moveLayer(from, to) {
  const d = app.doc;
  to = clamp(to, 0, d.layers.length - 1);
  if (from === to) return;
  finishTool();
  const [l] = d.layers.splice(from, 1);
  d.layers.splice(to, 0, l);
  d.active = to;
  d.commit('Move Layer');
}
function mergeDown() {
  const d = app.doc, i = d.active, top = d.layers[i], under = d.layers[i - 1];
  const c = cloneCanvas(under.canvas);
  if (top.visible) drawLayer(c.g, top, d.rect);
  under.canvas = c;
  d.layers.splice(i, 1);
  d.active = i - 1;
  d.commit('Merge Layer Down');
}
function flatten() {
  const d = app.doc;
  d.touch();
  d.layers = [d.newLayer('Background', cloneCanvas(d.recomposite()))];
  d.active = 0;
  d.commit('Flatten');
}
async function layerProps() {
  const d = app.doc, l = d.layer, name = el('input', { type: 'text', value: l.name }), vis = checkBox('Visible', l.visible, v => { l.visible = v; d.touch(); });
  const blend = selectBox(BLEND_MODES, l.blend, v => { l.blend = v; d.touch(); });
  const op = slider({ label: 'Opacity', min: 0, max: 100, value: Math.round(l.opacity * 100), onInput: v => { l.opacity = v / 100; d.touch(); } });
  if (!await dialog('Layer Properties', [field('Name', name), vis.node, field('Blend mode', blend), op.node], [['OK', true, true], ['Cancel', null]], { side: true })) return d.revert();
  l.name = name.value.trim() || l.name;
  d.commit('Layer Properties');
}

function toggleView(k) {
  app.view[k] = !app.view[k];
  store.set('view', app.view);
  applyView();
}
function applyView() {
  $('#side').hidden = !app.view.panels && !phone.matches;
  resizeView(true);
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  store.set('theme', t);
  requestRender();
}

function showShortcuts() {
  const rows = Object.values(COMMANDS).filter(c => c.key).map(c => [c.label.replace('…', ''), c.key.split('|')[0]]);
  const tools = Object.entries(TOOLBOX.reduce((m, [id, k]) => { (m[k] ||= []).push(TOOLS[id].label); return m; }, {})).map(([k, v]) => [v.join(', '), k]);
  const more = [['Swap colors', 'X'], ['Black and white', 'D'], ['Brush size', '[ / ]'], ['Zoom', 'Ctrl+Wheel'], ['Pan', 'Space+Drag'], ['Move by 1 px / 10 px (Move and Shape tools)', 'Arrows / Ctrl+Arrows'], ['Apply / cancel the current object', 'Enter / Esc']];
  dialog('Keyboard Shortcuts', [el('table', { className: 'keys' }, [...tools, ...more, ...rows].map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, el('kbd', {}, b)))))], [['Close', null, true]]);
}

/* ---------- commands: key alternatives are separated by | ---------- */

const hasSel = () => !!app.doc.sel;
const COMMANDS = {
  new: { label: 'New…', key: 'Alt+N', icon: 'new', run: newImageDialog },
  open: { label: 'Open…', key: 'Ctrl+O', icon: 'open', run: openDialogFiles },
  save: { label: 'Save', key: 'Ctrl+S', icon: 'save', run: save },
  saveAs: { label: 'Save As…', key: 'Ctrl+Shift+S', run: saveAs },
  share: { label: 'Share…', show: canShare, run: shareImage },
  print: { label: 'Print…', key: 'Ctrl+P', run: printImage },
  close: { label: 'Close', key: 'Alt+W', run: () => closeDoc(app.doc) },

  undo: { label: 'Undo', key: 'Ctrl+Z', icon: 'undo', raw: true, on: () => app.doc.hidx > 0 || !!app.tool.pending, run: () => { if (!cancelTool()) { app.doc.goto(app.doc.hidx - 1); fixView(); } } },
  redo: { label: 'Redo', key: 'Ctrl+Y|Ctrl+Shift+Z', icon: 'redo', raw: true, on: () => !app.tool.pending && app.doc.hidx < app.doc.hist.length - 1, run: () => { if (!app.tool.pending) { app.doc.goto(app.doc.hidx + 1); fixView(); } } },
  cut: { label: 'Cut', key: 'Ctrl+X', icon: 'cut', run: cutSelection },
  copy: { label: 'Copy', key: 'Ctrl+C', icon: 'copy', run: () => copySelection() },
  copyMerged: { label: 'Copy Merged', key: 'Ctrl+Shift+C', run: () => copySelection(true) },
  paste: { label: 'Paste', key: 'Ctrl+V', native: true, icon: 'paste', run: () => paste('layer') },
  pasteLayer: { label: 'Paste into New Layer', key: 'Ctrl+Shift+V', run: () => paste('new-layer') },
  pasteImage: { label: 'Paste into New Image', key: 'Ctrl+Alt+V', run: () => paste('new-image') },
  erase: { label: 'Erase Selection', key: 'Delete', run: () => eraseSelection() },
  fill: { label: 'Fill Selection', key: 'Backspace', run: () => fillSelection('primary') },
  fill2: { label: 'Fill with Secondary Color', key: 'Shift+Backspace', run: () => fillSelection('secondary') },
  invertSel: { label: 'Invert Selection', key: 'Ctrl+I', run: () => applySelection(fullMask(app.doc), 'invert', 'Invert Selection') },
  selectAll: { label: 'Select All', key: 'Ctrl+A', run: () => applySelection(fullMask(app.doc), 'replace', 'Select All') },
  deselect: { label: 'Deselect', key: 'Ctrl+D', icon: 'deselect', on: hasSel, run: () => { app.doc.sel = null; app.doc.commit('Deselect'); } },

  zoomIn: { label: 'Zoom In', key: 'Ctrl++|Ctrl+=', raw: true, run: () => stepZoom(1) },
  zoomOut: { label: 'Zoom Out', key: 'Ctrl+-', raw: true, run: () => stepZoom(-1) },
  zoomFit: { label: 'Zoom to Window', key: 'Ctrl+B', raw: true, run: () => fitView(true) },
  zoomSel: { label: 'Zoom to Selection', key: 'Ctrl+Shift+B', raw: true, on: hasSel, run: () => zoomToRect(app.doc.sel.bounds) },
  zoom100: { label: 'Actual Size', key: 'Ctrl+0', raw: true, run: () => { setZoom(1); centerView(); requestRender(); } },
  grid: { label: 'Pixel Grid', raw: true, check: () => app.view.grid, run: () => toggleView('grid') },
  rulers: { label: 'Rulers', raw: true, check: () => app.view.rulers, run: () => toggleView('rulers') },
  panels: { label: 'Panels', key: 'F8', raw: true, on: () => !phone.matches, check: () => app.view.panels, run: () => toggleView('panels') },
  theme: { label: 'Dark Theme', raw: true, check: () => document.documentElement.dataset.theme === 'dark', run: () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark') },

  crop: { label: 'Crop to Selection', key: 'Ctrl+Shift+X', icon: 'crop', on: hasSel, run: cropToSelection },
  resize: { label: 'Resize…', key: 'Ctrl+R', run: resizeDialog },
  canvasSize: { label: 'Canvas Size…', key: 'Ctrl+Shift+R', run: canvasSizeDialog },
  flipH: { label: 'Flip Horizontal', run: () => transformImage('h', 'Flip Horizontal') },
  flipV: { label: 'Flip Vertical', run: () => transformImage('v', 'Flip Vertical') },
  rotCW: { label: 'Rotate 90° Clockwise', key: 'Ctrl+H', run: () => transformImage('cw', 'Rotate 90° Clockwise') },
  rotCCW: { label: 'Rotate 90° Counter-Clockwise', key: 'Ctrl+G', run: () => transformImage('ccw', 'Rotate 90° Counter-Clockwise') },
  rot180: { label: 'Rotate 180°', key: 'Ctrl+J', run: () => transformImage(180, 'Rotate 180°') },
  flatten: { label: 'Flatten', key: 'Ctrl+Shift+F', on: () => app.doc.layers.length > 1, run: flatten },

  addLayer: { label: 'Add New Layer', key: 'Alt+Shift+N', run: () => { const d = app.doc; d.addLayer(`Layer ${d.layers.length + 1}`); d.commit('New Layer'); } },
  deleteLayer: { label: 'Delete Layer', key: 'Ctrl+Shift+Delete', on: () => app.doc.layers.length > 1, run: () => { const d = app.doc; d.layers.splice(d.active, 1); d.active = Math.max(0, d.active - 1); d.commit('Delete Layer'); } },
  dupLayer: { label: 'Duplicate Layer', key: 'Ctrl+Shift+D', run: () => { const d = app.doc, l = d.layer; d.layers.splice(++d.active, 0, { ...l, id: nextId++, name: `${l.name} copy` }); d.commit('Duplicate Layer'); } },
  mergeDown: { label: 'Merge Layer Down', key: 'Ctrl+M', on: () => app.doc.active > 0, run: mergeDown },
  importLayers: { label: 'Import from File…', run: async () => { const f = await chooseFiles(); if (f.length) importFiles(f); } },
  layerFlipH: { label: 'Flip Layer Horizontal', run: () => transformLayer('h', 'Flip Layer Horizontal') },
  layerFlipV: { label: 'Flip Layer Vertical', run: () => transformLayer('v', 'Flip Layer Vertical') },
  layer180: { label: 'Rotate Layer 180°', run: () => transformLayer(180, 'Rotate Layer 180°') },
  layerRotate: { label: 'Rotate / Zoom…', run: () => runEffect('rotateZoom') },
  layerUp: { label: 'Move Layer Up', key: 'Alt+PageUp', on: () => app.doc.active < app.doc.layers.length - 1, run: () => moveLayer(app.doc.active, app.doc.active + 1) },
  layerDown: { label: 'Move Layer Down', key: 'Alt+PageDown', on: () => app.doc.active > 0, run: () => moveLayer(app.doc.active, app.doc.active - 1) },
  layerTop: { label: 'Move Layer to Top', on: () => app.doc.active < app.doc.layers.length - 1, run: () => moveLayer(app.doc.active, app.doc.layers.length - 1) },
  layerBottom: { label: 'Move Layer to Bottom', on: () => app.doc.active > 0, run: () => moveLayer(app.doc.active, 0) },
  layerProps: { label: 'Layer Properties…', key: 'F4', run: layerProps },

  repeat: { label: 'Repeat Last Effect', key: 'Ctrl+F', on: () => !!lastEffect, run: () => runEffect(lastEffect, true) },
  shortcuts: { label: 'Keyboard Shortcuts', key: 'F1', raw: true, run: showShortcuts },
};
const EFFECT_KEYS = { autoLevel: 'Ctrl+Shift+L', blackWhite: 'Ctrl+Shift+G', curves: 'Ctrl+Shift+M', hueSaturation: 'Ctrl+Shift+U', invert: 'Ctrl+Shift+I', levels: 'Ctrl+L', posterize: 'Ctrl+Shift+P', sepia: 'Ctrl+Shift+E' };
for (const [id, def] of Object.entries(EFFECT_BY_ID)) COMMANDS['fx.' + id] = { label: def[0] + (def.length > 1 ? '…' : ''), key: EFFECT_KEYS[id], run: () => runEffect(id) };

const fxMenu = cat => Object.keys(EFFECTS[cat]).map(id => 'fx.' + id);
const MENUS = {
  File: ['new', 'open', 'importLayers', '-', 'save', 'saveAs', 'share', '-', 'print', '-', 'close'],
  Edit: ['undo', 'redo', '-', 'cut', 'copy', 'copyMerged', 'paste', 'pasteLayer', 'pasteImage', '-', 'erase', 'fill', 'fill2', '-', 'invertSel', 'selectAll', 'deselect'],
  View: ['zoomIn', 'zoomOut', 'zoomFit', 'zoomSel', 'zoom100', '-', 'grid', 'rulers', 'panels', 'theme'],
  Image: ['crop', 'resize', 'canvasSize', '-', 'flipH', 'flipV', '-', 'rotCW', 'rotCCW', 'rot180', '-', 'flatten'],
  Layers: ['addLayer', 'deleteLayer', 'dupLayer', 'mergeDown', 'importLayers', '-', 'layerFlipH', 'layerFlipV', 'layer180', 'layerRotate', '-', 'layerTop', 'layerUp', 'layerDown', 'layerBottom', '-', 'layerProps'],
  Adjustments: fxMenu('Adjustments'),
  Effects: ['repeat', '-', ...Object.keys(EFFECTS).filter(k => k !== 'Adjustments' && k !== 'Layer').map(k => [k, fxMenu(k)])],
  Help: ['shortcuts'],
};

async function runCmd(id) {
  const c = COMMANDS[id];
  if (view.busy() || effectBusy || (c.on && !c.on())) return;
  if (!c.raw) finishTool();
  if (!c.raw && c.on && !c.on()) return;
  try { await c.run(); } catch (e) { console.error(e); toast(`Something went wrong: ${e.message}`); }
}

/* ---------- menu bar ---------- */

function buildMenus() {
  const bar = $('#menubar');
  const toggle = $('#menuToggle');
  let open = null;
  const drawer = on => { bar.classList.toggle('open', on); toggle.setAttribute('aria-expanded', on); };
  toggle.innerHTML = icon(ICONS.menu);
  toggle.onclick = () => { show(null); setSheet(null); drawer(!bar.classList.contains('open')); };
  const item = id => {
    if (id === '-') return el('hr');
    if (Array.isArray(id)) return el('div', { className: 'sub', role: 'none' }, el('button', { type: 'button', role: 'menuitem', 'aria-haspopup': 'true', onclick: e => e.currentTarget.parentElement.classList.toggle('open') }, el('span', {}, id[0]), el('kbd', {}, '▸')), el('div', { className: 'menu', role: 'menu' }, id[1].map(item)));
    const c = COMMANDS[id];
    return el('button', { type: 'button', role: c.check ? 'menuitemcheckbox' : 'menuitem', 'aria-checked': c.check && String(c.check()), disabled: !!c.on && !c.on(), onclick: () => { show(null); drawer(false); runCmd(id); } },
      el('span', {}, c.label), c.key ? el('kbd', {}, c.key.split('|')[0]) : null);
  };
  const show = (b, focus) => {
    if (open) { open.setAttribute('aria-expanded', 'false'); open.nextElementSibling.replaceChildren(); }
    open = b;
    if (!b) return;
    b.setAttribute('aria-expanded', 'true');
    b.nextElementSibling.replaceChildren(...MENUS[b.textContent].filter(id => COMMANDS[id]?.show?.() ?? true).map(item));
    if (focus) $('button:not(:disabled)', b.nextElementSibling)?.focus();
  };
  for (const name of Object.keys(MENUS)) {
    const b = el('button', { type: 'button', role: 'menuitem', 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: () => show(open === b ? null : b), onpointerenter: e => e.pointerType === 'mouse' && !phone.matches && open && open !== b && show(b) }, name);
    bar.append(el('div', { className: 'top', role: 'none' }, b, el('div', { className: 'menu', role: 'menu' })));
  }
  addEventListener('pointerdown', e => { if (!bar.contains(e.target) && !toggle.contains(e.target)) { if (open) show(null); drawer(false); } }, true);
  bar.addEventListener('keydown', e => {
    if (!open && e.key !== 'ArrowDown') return;
    const tops = [...bar.querySelectorAll('.top > button')], top = open || e.target, move = d => show(tops[(tops.indexOf(top) + d + tops.length) % tops.length], true);
    const menu = e.target.closest('.menu') || top.nextElementSibling, list = [...menu.querySelectorAll(':scope > button:not(:disabled), :scope > .sub > button')], i = list.indexOf(e.target), sub = e.target.parentElement;
    const act = {
      ArrowDown: () => open ? list[(i + 1) % list.length]?.focus() : show(e.target, true), ArrowUp: () => list[(i - 1 + list.length) % list.length]?.focus(),
      ArrowRight: () => sub.className === 'sub' ? $('.menu button', sub).focus() : move(1),
      ArrowLeft: () => menu.parentElement.className === 'sub' ? menu.previousElementSibling.focus() : move(-1),
      Escape: () => { show(null); drawer(false); top.focus(); },
    }[e.key];
    if (act) { e.preventDefault(); act(); }
    e.stopPropagation();
  });
}

function buildToolbar() {
  $('#quick').append(...['new', 'open', 'save', '|', 'cut', 'copy', 'paste', 'crop', 'deselect', '|', 'undo', 'redo'].map(id => {
    if (id === '|') return el('i', { className: 'sep' });
    const c = COMMANDS[id];
    return iconButton(c.icon, `${c.label.replace('…', '')} (${c.key.split('|')[0]})`, () => runCmd(id));
  }));
  // keep the text focused: closing the on-screen keyboard would move the buttons mid-tap
  $('#pending').onmousedown = e => e.preventDefault();
  $('#finish').onclick = () => { finishTool(); };
  $('#cancel').onclick = () => { cancelTool(); };
  $('#zoomOut').onclick = () => stepZoom(-1);
  $('#zoomIn').onclick = () => stepZoom(1);
  $('#zoomValue').onclick = () => runCmd('zoom100');
  $('#zoomFit').onclick = () => fitView(true);
  $('#zoomRange').oninput = e => setZoom(2 ** e.target.value);
}

/* ---------- keyboard ---------- */

const KEYMAP = {};
for (const id in COMMANDS) for (const k of COMMANDS[id].key?.split('|') || []) KEYMAP[k.toLowerCase()] = id;

function comboOf(e) {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code); // digits need Shift on some layouts
  let key = e.ctrlKey && digit ? digit[1] : e.key.toLowerCase();
  const symbol = key === '+' || key === '=' || key === '-';
  // Alt changes the character on macOS and some layouts: use the physical letter
  if (e.altKey && /^Key[A-Z]$/.test(e.code) && !/^[a-z]$/.test(key)) key = e.code[3].toLowerCase();
  return `${e.ctrlKey || e.metaKey ? 'ctrl+' : ''}${e.altKey ? 'alt+' : ''}${e.shiftKey && !symbol && !(digit && e.ctrlKey) ? 'shift+' : ''}${key}`;
}

function onKey(e) {
  const text = $('#textInput');
  if (e.target === text) {
    if (e.isComposing) return;
    if (e.key === 'Escape') { text.blur(); cancelTool(); e.preventDefault(); return; }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { finishTool(); e.preventDefault(); return; }
    if (!(e.ctrlKey || e.metaKey) || !['s', 'o'].includes(e.key.toLowerCase())) return;
  } else if (isTyping(e.target)) {
    if (e.key === 'Escape' || e.key === 'Enter') { e.target.blur(); if (e.key === 'Enter') e.preventDefault(); }
    return;
  }
  if (effectBusy) return e.preventDefault();
  const combo = comboOf(e), id = KEYMAP[combo], tool = app.tool;
  // keep Tab, Enter and Space usable for people navigating controls with the keyboard
  const onControl = e.target.matches?.('button, input') && e.target.matches(':focus-visible');
  if (onControl && ['tab', 'enter', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(combo)) return;
  if (id) {
    if (COMMANDS[id].native) return; // handled by the paste event
    e.preventDefault();
    if (!e.repeat || ['undo', 'redo', 'zoomIn', 'zoomOut'].includes(id)) runCmd(id);
    return;
  }
  if (view.busy()) return;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (arrows && tool.nudge && !e.altKey) { e.preventDefault(); const k = e.ctrlKey || e.metaKey ? 10 : 1; tool.nudge(arrows[0] * k, arrows[1] * k); refreshPending(); return; }
  if (e.key === 'Enter' && tool.pending) { e.preventDefault(); finishTool(); return; }
  if (e.key === 'Escape') { if (!cancelTool() && app.doc.sel) runCmd('deselect'); return; }
  if (e.key === '[' || e.key === ']') { // reachable through AltGr on many layouts
    const s = app.opts.size, step = Math.max(1, Math.round(s * .1));
    setOpt('size', clamp(s + (e.key === ']' ? step : -step), 1, 300));
    renderOptions();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toUpperCase();
  if (key === 'X') return swapColors();
  if (key === 'D') return resetColors();
  const group = TOOLBOX.filter(t => t[1] === key).map(t => t[0]);
  if (group.length) setTool(group[(group.indexOf(toolId()) + 1) % group.length]);
}

/* ---------- startup ---------- */

function start() {
  Object.assign(app.opts, store.get('opts', {}));
  if (phone.matches) app.view.rulers = false;
  Object.assign(app.view, store.get('view', {}));
  [app.primary, app.secondary] = store.get('colors', [app.primary, app.secondary]);
  setTheme(store.get('theme', matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  app.tool = TOOLS.brush;
  initView();
  initPointer();
  initClipboardAndDrop();
  buildMenus();
  buildToolbar();
  buildToolbox();
  buildColors();
  buildLayerPanel();
  initPhone();
  applyView();
  blankDoc(800, 600, '#fff').pristine = true;
  toolChanged();

  const text = $('#textInput');
  text.addEventListener('input', () => { TOOLS.text.refresh(); if (TOOLS.text.pending) TOOLS.text.reveal(); });
  document.addEventListener('selectionchange', () => { if (document.activeElement === text) drawOverlay(); });
  text.addEventListener('selectionchange', drawOverlay);
  addEventListener('keydown', onKey);
  // give the keyboard back to the canvas after using a control in the options bar
  document.addEventListener('change', e => { if (!e.target.closest('dialog') && !e.target.matches('textarea')) { if (TOOLS.text.pending) text.focus(); else if (!e.target.matches('input[type=number], input[type=text]')) e.target.blur(); } });
  addEventListener('beforeunload', e => { if (app.docs.some(d => d.modified) || app.tool.pending) e.preventDefault(); });
}
start();
