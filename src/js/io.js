'use strict';
/* Files and clipboard: import, export, layered OpenRaster projects, copy and paste. */

/* ---------- decoding ---------- */

/** Decode any image the browser understands into a canvas. */
async function decodeImage(blob) {
  let img, url;
  try { img = await createImageBitmap(blob); }
  catch { // SVG and a few others only load through <img>
    url = URL.createObjectURL(blob);
    img = new Image();
    img.src = url;
    try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('This is not an image your browser can read.'); }
  }
  let w = img.width || 512, h = img.height || 512;
  if (!validSize(w, h)) {
    const k = Math.min(MAX_DIM / w, MAX_DIM / h, Math.sqrt(MAX_AREA / w / h)), was = `${w} × ${h}`;
    w = Math.max(1, Math.floor(w * k)); h = Math.max(1, Math.floor(h * k));
    toast(`The image was reduced from ${was} to ${w} × ${h}, the largest size this browser can edit.`);
  }
  const c = drawnCanvas(w, h, g => g.drawImage(img, 0, 0, w, h));
  img.close?.();
  if (url) URL.revokeObjectURL(url);
  return c;
}
const baseName = n => n.replace(/\.[^.]+$/, '') || 'Untitled';
const isProject = f => /\.ora$/i.test(f.name || '');

async function openFiles(files, handles = []) {
  finishTool();
  for (const [i, f] of [...files].entries()) {
    try {
      let doc;
      if (isProject(f)) doc = await readOra(f);
      else {
        const c = await decodeImage(f);
        doc = new Doc(baseName(f.name), c.width, c.height);
        doc.addLayer('Background', c);
      }
      if (handles[i]) doc.file = { handle: handles[i], ext: f.name.split('.').pop().toLowerCase() };
      addDoc(doc, 'Open Image');
    } catch (e) { toast(`Could not open ${f.name}: ${e.message}`); }
  }
}

/** Import files as new layers. A single image stays floating so it can be placed. */
async function importFiles(files) {
  finishTool();
  const doc = app.doc, imgs = [];
  for (const f of files) {
    try { imgs.push({ name: baseName(f.name || 'Image'), canvas: isProject(f) ? (await readOra(f)).recomposite() : await decodeImage(f) }); }
    catch (e) { toast(`Could not import ${f.name}: ${e.message}`); }
  }
  if (!imgs.length || !await ensureRoom(doc, Math.max(...imgs.map(i => i.canvas.width)), Math.max(...imgs.map(i => i.canvas.height)))) return;
  if (app.doc !== doc) switchDoc(doc);
  if (imgs.length === 1) {
    const [{ name, canvas }] = imgs;
    doc.addLayer(name);
    return floatImage(canvas, ...placeInView(canvas), 'Import Image');
  }
  for (const { name, canvas } of imgs) doc.addLayer(name, drawnCanvas(doc.w, doc.h, g => g.drawImage(canvas, 0, 0)));
  doc.commit('Import Images');
}

/** Top-left position that centres an image on the visible part of the document. */
function placeInView(c) {
  const d = app.doc, v = intersect({ x: -d.ox / d.zoom, y: -d.oy / d.zoom, w: view.w / d.zoom, h: view.h / d.zoom }, d.rect);
  return ['x', 'y'].map(k => {
    const s = k === 'x' ? 'w' : 'h', size = c[s === 'w' ? 'width' : 'height'];
    return Math.round(size >= d[s] ? 0 : clamp(v[k] + (v[s] - size) / 2, 0, d[s] - size));
  });
}

/** Offer to grow the canvas when an image does not fit. Returns false when cancelled. */
async function ensureRoom(d, w, h) {
  if (w <= d.w && h <= d.h) return true;
  const a = await ask('Image is larger than the canvas', `The image (${w} × ${h}) is larger than the canvas (${d.w} × ${d.h}).`,
    [['Expand canvas', 'expand', true], ['Keep canvas size', 'keep'], ['Cancel', null]]);
  if (!a) return false;
  if (a === 'expand') { d.resizeCanvas(Math.max(w, d.w), Math.max(h, d.h), 0, 0); if (d.fitted) fitView(); }
  return true;
}

async function chooseFiles(multiple = true) {
  return new Promise(res => {
    const i = el('input', { type: 'file', multiple, accept: 'image/*,.ora' });
    i.onchange = () => res([...i.files]);
    i.oncancel = () => res([]);
    i.click();
  });
}
/** Open dialog; keeps file handles when available so Save can write back. */
async function openDialogFiles() {
  if (!window.showOpenFilePicker) return openFiles(await chooseFiles());
  let handles;
  try {
    handles = await showOpenFilePicker({ multiple: true, types: [{ description: 'Images', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.svg', '.avif', '.ico'], 'image/openraster': ['.ora'] } }] });
  } catch (e) { if (e.name === 'AbortError') return; return openFiles(await chooseFiles()); }
  openFiles(await Promise.all(handles.map(h => h.getFile())), handles);
}

/* ---------- encoding ---------- */

const FORMATS = {
  png: { name: 'PNG', mime: 'image/png' },
  jpg: { name: 'JPEG', mime: 'image/jpeg', quality: true, opaque: true },
  webp: { name: 'WebP', mime: 'image/webp', quality: true },
  bmp: { name: 'BMP', mime: 'image/bmp', opaque: true },
  ora: { name: 'OpenRaster (keeps layers)', mime: 'image/openraster', layers: true },
};
const EXT_ALIAS = { jpeg: 'jpg', jpe: 'jpg', jfif: 'jpg' };

const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('The browser could not encode the image.')), type, q));

async function encodeDoc(d, ext, quality = 92) {
  const f = FORMATS[ext];
  if (f.layers) return writeOra(d);
  let c = d.recomposite();
  if (f.opaque) c = drawnCanvas(d.w, d.h, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, d.w, d.h); g.drawImage(d.comp, 0, 0); });
  if (ext === 'bmp') return encodeBmp(c);
  const b = await toBlob(c, f.mime, quality / 100);
  if (b.type !== f.mime) throw new Error(`Your browser cannot write ${f.name} files.`);
  return b;
}
function encodeBmp(c) {
  const { width: w, height: h } = c, s = pixelsOf(c).data, row = (w * 3 + 3) & ~3, buf = new ArrayBuffer(54 + row * h), v = new DataView(buf), o = new Uint8Array(buf);
  v.setUint16(0, 0x424d); v.setUint32(2, buf.byteLength, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true);
  v.setInt32(18, w, true); v.setInt32(22, h, true); v.setUint16(26, 1, true); v.setUint16(28, 24, true); v.setUint32(34, row * h, true);
  v.setInt32(38, 3780, true); v.setInt32(42, 3780, true);
  for (let y = 0; y < h; y++) for (let x = 0, p = 54 + (h - 1 - y) * row, i = y * w * 4; x < w; x++, i += 4) { o[p++] = s[i + 2]; o[p++] = s[i + 1]; o[p++] = s[i]; }
  return new Blob([buf], { type: 'image/bmp' });
}

function download(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function markSaved(d, entry) {
  d.saved = entry;
  docChanged();
}

async function save() {
  finishTool();
  const d = app.doc, f = d.file, ext = f && (EXT_ALIAS[f.ext] || f.ext);
  // Write straight back only if nothing would be lost silently.
  if (!f?.handle || !FORMATS[ext] || (d.layers.length > 1 && !FORMATS[ext].layers && !f.flatOk)) return saveAs();
  const entry = d.hist[d.hidx];
  try {
    const w = await f.handle.createWritable();
    await w.write(await encodeDoc(d, ext, f.quality));
    await w.close();
    markSaved(d, entry);
    toast(`Saved ${f.handle.name}`);
  } catch (e) { if (e.name !== 'AbortError') toast(`Could not save: ${e.message}`); }
}

async function saveAs() {
  finishTool();
  const d = app.doc, cur = d.file && (EXT_ALIAS[d.file.ext] || d.file.ext);
  const name = el('input', { type: 'text', value: d.name, spellcheck: false });
  const format = selectBox(Object.fromEntries(Object.entries(FORMATS).map(([k, f]) => [k, `${f.name} (.${k})`])), d.layers.length > 1 ? 'ora' : FORMATS[cur] ? cur : 'png', () => update());
  const quality = slider({ label: 'Quality', min: 1, max: 100, value: store.get('quality', 92), onInput: () => update() });
  const info = el('p', { className: 'note' });
  let run = 0;
  const update = async () => {
    const f = FORMATS[format.value], id = ++run;
    quality.node.hidden = !f.quality;
    const notes = [d.layers.length > 1 && !f.layers && 'Layers will be flattened in the file.', f.opaque && 'Transparency will become white.'].filter(Boolean).join(' ');
    info.textContent = notes;
    await new Promise(r => setTimeout(r, 150));
    if (id !== run) return;
    try { const b = await encodeDoc(d, format.value, quality.value); if (id === run) info.textContent = `File size: ${formatBytes(b.size)}. ${notes}`; }
    catch (e) { info.textContent = e.message; }
  };
  update();
  const ok = await dialog('Save As', [field('File name', name), field('Format', format), quality.node, info], [['Save', true, true], ['Cancel', null]]);
  run++;
  if (!ok) return;
  store.set('quality', quality.value);
  const ext = format.value, entry = d.hist[d.hidx], file = `${name.value.trim() || 'Untitled'}.${ext}`;
  try {
    let handle = null;
    if (window.showSaveFilePicker) {
      try { handle = await showSaveFilePicker({ suggestedName: file, types: [{ description: FORMATS[ext].name, accept: { [FORMATS[ext].mime]: ['.' + ext] } }] }); }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const blob = await encodeDoc(d, ext, quality.value);
    if (handle) { const w = await handle.createWritable(); await w.write(blob); await w.close(); }
    else download(blob, file);
    d.name = baseName(handle?.name || file);
    d.file = { handle, ext, quality: quality.value, flatOk: true };
    markSaved(d, entry);
  } catch (e) { toast(`Could not save: ${e.message}`); }
}

/** Hand the flattened image to the system share sheet (Photos, messages...). */
async function shareImage() {
  const file = new File([await encodeDoc(app.doc, 'png')], `${app.doc.name}.png`, { type: 'image/png' });
  try { await navigator.share({ files: [file] }); }
  catch (e) { if (e.name !== 'AbortError') toast(`Could not share: ${e.message}`); }
}
const canShare = () => !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] });

function printImage() {
  finishTool();
  const img = $('#printImage');
  img.onload = () => window.print();
  img.src = app.doc.recomposite().toDataURL();
}

/* ---------- OpenRaster (.ora): a zip of PNG layers, also read by GIMP and Krita ---------- */

const ORA_OPS = { 'source-over': 'svg:src-over', lighter: 'svg:plus', ...Object.fromEntries(['multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'hue', 'saturation', 'color', 'luminosity'].map(m => [m, 'svg:' + m])) };

async function writeOra(d) {
  const xml = document.implementation.createDocument(null, 'image'), root = xml.documentElement, stack = xml.createElement('stack');
  root.setAttribute('version', '0.0.3'); root.setAttribute('w', d.w); root.setAttribute('h', d.h);
  root.append(stack);
  const files = [['mimetype', new TextEncoder().encode('image/openraster')]], bytes = async c => new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer());
  for (const [i, l] of d.layers.entries()) {
    const n = xml.createElement('layer'), src = `data/layer${i}.png`;
    const at = { name: l.name, src, x: 0, y: 0, opacity: +l.opacity.toFixed(4), visibility: l.visible ? 'visible' : 'hidden', 'composite-op': ORA_OPS[l.blend] || 'html-paint:' + l.blend };
    if (i === d.active) at.selected = 'true';
    for (const k in at) n.setAttribute(k, at[k]);
    stack.prepend(n); // topmost layer first
    files.push([src, await bytes(l.canvas)]);
  }
  files.splice(1, 0, ['stack.xml', new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8"?>' + new XMLSerializer().serializeToString(xml))]);
  const k = Math.min(1, 256 / Math.max(d.w, d.h)), comp = d.recomposite(), tw = Math.max(1, Math.round(d.w * k)), th = Math.max(1, Math.round(d.h * k));
  files.push(['mergedimage.png', await bytes(comp)], ['Thumbnails/thumbnail.png', await bytes(drawnCanvas(tw, th, g => g.drawImage(comp, 0, 0, tw, th)))]);
  return zip(files, 'image/openraster');
}

async function readOra(file) {
  const files = await unzip(file), entry = files.get('stack.xml');
  if (!entry) throw new Error('stack.xml is missing.');
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(await entry()), 'text/xml'), root = xml.documentElement;
  const w = +root.getAttribute('w'), h = +root.getAttribute('h');
  if (root.tagName !== 'image' || !validSize(w, h)) throw new Error('Invalid OpenRaster file.');
  const d = new Doc(baseName(file.name), w, h), ops = Object.fromEntries(Object.entries(ORA_OPS).map(([k, v]) => [v, k]));
  let active = 0;
  for (const n of [...root.getElementsByTagName('layer')].reverse()) {
    const at = (k, def) => n.getAttribute(k) ?? def, data = files.get(at('src'));
    if (!data) continue;
    const img = await decodeImage(new Blob([await data()], { type: 'image/png' }));
    const l = d.addLayer(at('name', 'Layer'), drawnCanvas(w, h, g => g.drawImage(img, +at('x', 0), +at('y', 0)))), op = at('composite-op', 'svg:src-over');
    l.opacity = clamp(+at('opacity', 1), 0, 1) || 0; l.visible = at('visibility', 'visible') !== 'hidden';
    const mode = ops[op] || op.replace(/^html-paint:/, '');
    l.blend = mode in BLEND_MODES ? mode : 'source-over';
    if (at('selected') === 'true') active = d.active;
  }
  if (!d.layers.length) throw new Error('The file contains no layer.');
  d.active = active;
  return d;
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };

/** Uncompressed zip (PNG data would not shrink anyway). */
function zip(files, type) {
  const parts = [], dir = [];
  let off = 0;
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name), common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true); common.setUint16(8, 0x21, true); // version, 1980-01-01
    common.setUint32(10, crc32(data), true); common.setUint32(14, data.length, true); common.setUint32(18, data.length, true); common.setUint16(22, n.length, true);
    parts.push(new Uint8Array([0x50, 0x4b, 3, 4]), common.buffer, n, data);
    const tail = new DataView(new ArrayBuffer(14)); // comment, disk, attributes, offset
    tail.setUint32(10, off, true);
    dir.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), common.buffer, tail.buffer, n);
    off += 30 + n.length + data.length;
  }
  const size = dir.reduce((t, p) => t + p.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x504b0506); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...dir, end.buffer], { type });
}
/** Map of file name to an async reader. */
async function unzip(blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), v = new DataView(b.buffer), out = new Map();
  let e = b.length - 22;
  while (e >= 0 && v.getUint32(e) !== 0x504b0506) e--;
  if (e < 0) throw new Error('Not a valid OpenRaster file.');
  for (let i = 0, p = v.getUint32(e + 16, true), n = v.getUint16(e + 10, true); i < n; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    out.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)), async () => {
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = b.subarray(s, s + size);
      if (!method) return raw;
      return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

/* ---------- clipboard ----------
 * Copies are kept in memory (lossless, with their position) and also sent to the
 * system clipboard as PNG, so images can travel to and from other applications. */

function copySelection(merged = false) {
  finishTool();
  const d = app.doc, b = d.sel ? d.sel.bounds : d.rect, c = cropCanvas(merged ? d.recomposite() : d.layer.canvas, b);
  if (d.sel) { c.g.globalCompositeOperation = 'destination-in'; c.g.drawImage(d.sel.mask, -b.x, -b.y); c.g.globalCompositeOperation = 'source-over'; }
  app.clip = { canvas: c, x: b.x, y: b.y };
  if (navigator.clipboard?.write && window.ClipboardItem)
    navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(c, 'image/png') })]).catch(() => toast('Copied inside html_paint only: the browser blocked the system clipboard.'));
  else toast('Copied inside html_paint only: no system clipboard access.');
}
function cutSelection() {
  if (!canPaint()) return;
  copySelection();
  eraseSelection('Cut');
}

/** Same picture? The system clipboard re-encodes pixels, so allow small differences. */
function samePicture(a, b) {
  if (a.width !== b.width || a.height !== b.height) return false;
  const p = pixelsOf(a).data, q = pixelsOf(b).data;
  for (let i = 0; i < p.length; i += 4) {
    if (Math.abs(p[i + 3] - q[i + 3]) > 2) return false;
    if (p[i + 3] > 200) for (let c = i; c < i + 3; c++) if (Math.abs(p[c] - q[c]) > 3) return false;
  }
  return true;
}
async function clipFromBlob(blob) {
  const canvas = await decodeImage(blob);
  return app.clip && samePicture(canvas, app.clip.canvas) ? app.clip : { canvas };
}
async function readClipboard() {
  try {
    for (const item of await navigator.clipboard.read()) {
      const t = item.types.find(t => t.startsWith('image/'));
      if (t) return await clipFromBlob(await item.getType(t));
    }
  } catch { /* denied or unsupported: use the internal copy */ }
  return app.clip;
}

/** mode: 'layer' (active layer) | 'new-layer' | 'new-image' */
async function paste(mode, clip) {
  clip ||= await readClipboard();
  if (!clip) return toast('There is no image to paste. If you copied one elsewhere, press Ctrl+V.');
  const c = clip.canvas;
  finishTool();
  if (mode === 'new-image') {
    const doc = new Doc('Untitled', c.width, c.height);
    doc.addLayer('Background', cloneCanvas(c));
    return addDoc(doc, 'Paste into New Image');
  }
  const d = app.doc;
  if (mode === 'layer' && !canPaint()) return;
  if (!await ensureRoom(d, c.width, c.height)) return;
  if (mode === 'new-layer') d.addLayer(`Layer ${d.layers.length + 1}`);
  const fits = clip.x != null && clip.x + c.width <= d.w && clip.y + c.height <= d.h;
  floatImage(c, ...(fits ? [clip.x, clip.y] : placeInView(c)), mode === 'layer' ? 'Paste' : 'Paste into New Layer');
}

function initClipboardAndDrop() {
  document.addEventListener('paste', async e => {
    if (isTyping(e.target) || $('dialog[open]')) return;
    e.preventDefault();
    const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/'));
    try { await paste('layer', f ? await clipFromBlob(f) : app.clip); } catch (err) { toast(`Could not paste: ${err.message}`); }
  });
  const hint = $('#dropHint'), hasFiles = e => e.dataTransfer?.types.includes('Files');
  addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); if (!$('dialog[open]')) hint.hidden = false; } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) hint.hidden = true; });
  addEventListener('drop', async e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    hint.hidden = true;
    const files = [...e.dataTransfer.files];
    if (!files.length || $('dialog[open]')) return;
    const a = await ask('Dropped files', files.length > 1 ? `What should happen with these ${files.length} files?` : `What should happen with “${files[0].name}”?`,
      [['Add as layers', 'import', true], ['Open', 'open'], ['Cancel', null]]);
    if (a === 'import') importFiles(files);
    if (a === 'open') openFiles(files);
  });
}
