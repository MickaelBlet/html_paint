// Regenerates docs/images/*.png from the built index.html (run scripts/build.sh first).
//
// Usage, from anywhere:
//   npm install --prefix /tmp/pw playwright-core
//   NODE_PATH=/tmp/pw/node_modules CHROME=/path/to/chrome node tools/screenshots.js
// CHROME may be left out if the Chromium build matching playwright-core is installed.
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'docs/images');
const EXE = process.env.CHROME || undefined;
const APP = 'file://' + ROOT + '/index.html';

// Sample picture: a lake between mountains, drawn as SVG and rendered to PNG.
const LANDSCAPE = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fa3d6"/><stop offset="1" stop-color="#f3d9b8"/></linearGradient></defs>
  <rect width="1200" height="800" fill="url(#s)"/><circle cx="880" cy="210" r="70" fill="#fff4cf"/>
  <path d="M0 470 L170 290 L260 370 L420 200 L560 360 L650 300 L820 450 L960 330 L1080 400 L1200 320 V520 H0Z" fill="#7f93a8"/>
  <path d="M380 236 L420 200 L462 248 L440 240 L420 258 L400 242Z M935 352 L960 330 L990 356 L970 352 L960 362Z" fill="#f4f6f8"/>
  <path d="M0 500 C160 440 300 470 420 450 S700 410 820 460 S1060 430 1200 470 V540 H0Z" fill="#4f6b52"/>
  <rect y="530" width="1200" height="270" fill="#3d7ca6"/>
  <path d="M0 530 C200 545 300 520 500 538 S900 520 1200 536 V530 H0Z" fill="#355f45"/>
  <path d="M0 800 V690 C150 650 300 700 420 720 S520 790 560 800Z" fill="#c9b48a"/>
  <g fill="#2f4a33">${[60, 120, 170, 230, 1010, 1070, 1130].map((x, i) => `<path d="M${x} ${520 - i % 2 * 12} l-22 0 l22 -80 l22 80z"/>`).join('')}</g></svg>`;

// Red numbered markers at the top-right corner of each target.
async function badges(page, list) {
  const hs = [];
  for (const [loc, n] of list) {
    const b = await loc.first().boundingBox();
    if (!b) throw new Error('no box for marker ' + n);
    const vw = page.viewportSize().width;
    hs.push({ x: Math.min(vw - 14, b.x + b.width), y: Math.max(14, b.y), n });
  }
  await page.evaluate(hs => {
    for (const { x, y, n } of hs) {
      const d = document.createElement('div');
      d.className = 'doc-badge'; d.textContent = n;
      Object.assign(d.style, { position: 'fixed', left: x - 13 + 'px', top: y - 13 + 'px', width: '24px', height: '24px', borderRadius: '50%',
        background: '#d42a1e', color: '#fff', font: '700 14px/24px system-ui,sans-serif', textAlign: 'center', zIndex: 2147483647,
        boxShadow: '0 0 0 2px #fff', pointerEvents: 'none' });
      (document.querySelector('dialog[open]') || document.body).append(d);
    }
  }, hs);
}
const clearBadges = page => page.evaluate(() => document.querySelectorAll('.doc-badge').forEach(e => e.remove()));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });

async function open(browser, opts) {
  const ctx = await browser.newContext({ colorScheme: 'light', ...opts });
  await ctx.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('html_paint.theme', JSON.stringify('light')); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(APP);
  await page.waitForTimeout(300);
  return page;
}

/** Opens the sample picture as if chosen with File > Open. */
async function openPicture(page, png) {
  await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    await openFiles([new File([bytes], 'lake.png', { type: 'image/png' })]);
  }, png.toString('base64'));
  await page.waitForTimeout(300);
}

// Screen position of an image pixel.
const at = (page, x, y) => page.evaluate(([x, y]) => {
  const r = document.getElementById('stage').getBoundingClientRect(), d = app.doc;
  return [r.left + d.ox + x * d.zoom, r.top + d.oy + y * d.zoom];
}, [x, y]);
async function drag(page, [x0, y0], [x1, y1], steps = 12) {
  await page.mouse.move(...await at(page, x0, y0)); await page.mouse.down();
  const [a, b] = await at(page, x1, y1);
  await page.mouse.move(a, b, { steps }); await page.mouse.up();
}
const tool = (page, id, opts = {}) => page.evaluate(([id, opts]) => { setTool(id); for (const k in opts) setOpt(k, opts[k]); renderOptions(); }, [id, opts]);
const color = (page, which, hex) => page.evaluate(([w, h]) => setColor(w, { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16), a: 255 }), [which, hex]);
const newLayer = (page, name) => page.evaluate(n => { runCmd('addLayer'); app.doc.layer.name = n; docChanged(); }, name);
const cmd = (page, id) => page.evaluate(id => runCmd(id), id);

/** Builds the sample document: picture, a shape layer and a text layer. */
async function scene(page, png) {
  await openPicture(page, png);
  await newLayer(page, 'Shapes');
  await tool(page, 'shape', { shape: 'star5', shapeDraw: 'both', size: 6, dash: 'solid', fill: 'solid', constrain: false });
  await color(page, 'primary', '#8a4b00'); await color(page, 'secondary', '#ffd23f');
  await drag(page, [1000, 600], [1120, 715]);
  await page.keyboard.press('Enter');
  await newLayer(page, 'Title');
  await tool(page, 'text', { font: 'Georgia', fontSize: 84, bold: true, italic: false, align: 'left', fill: 'solid' });
  await color(page, 'primary', '#ffffff');
  await page.mouse.click(...await at(page, 70, 70));
  await page.keyboard.type('Lake Serein');
  await page.keyboard.press('Control+Enter');
  await color(page, 'primary', '#1d3557'); await color(page, 'secondary', '#ffffff');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: EXE });
  const svgPage = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await svgPage.setContent(`<style>body{margin:0}</style>${LANDSCAPE}`);
  const png = await svgPage.locator('svg').screenshot();
  await svgPage.close();
  const D = 1.6, W = 1600, H = 1000;

  // Main window
  const page = await open(browser, { viewport: { width: W, height: H }, deviceScaleFactor: D });
  await scene(page, png);
  await tool(page, 'brush', { size: 12, hardness: 80 });
  await page.mouse.move(W - 5, H - 5);
  await badges(page, [[page.locator('#menubar .top').last(), 1], [page.locator('#tabs > *'), 2], [page.locator('#quick'), 3], [page.locator('#options'), 4],
    [page.locator('#tools'), 5], [page.locator('#stage'), 6], [page.locator('#side [data-name=colors]'), 7], [page.locator('#side [data-name=history] h2'), 8],
    [page.locator('#layers'), 9], [page.locator('#layerControls'), 10], [page.locator('#layerButtons'), 11], [page.locator('#hint'), 12], [page.locator('footer .zoom'), 13]]);
  await shot(page, 'overview.png');
  await clearBadges(page);

  // Selection: magic wand on the lake
  await page.evaluate(() => { app.doc.setActive(0); });
  await tool(page, 'wand', { selMode: 'replace', contiguous: true, tolerance: 10, sampleAll: false });
  await page.mouse.click(...await at(page, 600, 650));
  await page.mouse.move(W - 5, H - 5);
  await page.waitForTimeout(300);
  await badges(page, [[page.locator('#tools [data-tool=rect]'), 1], [page.locator('#tools [data-tool=wand]'), 2], [page.locator('#options .field').nth(0), 3],
    [page.locator('#options .field').nth(1), 4], [page.locator('#options .field, #options label').nth(2), 5], [page.locator('#stSel'), 6], [page.locator('#quick button').nth(7), 7]]);
  await shot(page, 'selection.png');
  await clearBadges(page);

  // Adjustment with live preview, limited to the selection
  page.evaluate(() => runEffect('hueSaturation'));
  await page.waitForSelector('dialog[open]');
  const dlg = page.locator('dialog[open]');
  const setRange = async (i, v) => { const n = dlg.locator('input[type=number]').nth(i); await n.fill(String(v)); await n.press('Tab'); };
  await setRange(0, -45); await setRange(1, 140);
  await page.waitForTimeout(800);
  await badges(page, [[dlg.locator('h2'), 1], [dlg.locator('input[type=range]').nth(0), 2], [dlg.locator('input[type=number]').nth(0), 3],
    [dlg.locator('.buttons button').nth(0), 4], [dlg.locator('.buttons button').nth(1), 5]]);
  await shot(page, 'adjustment.png');
  await clearBadges(page);
  await dlg.locator('.buttons button').nth(1).click();
  await page.waitForTimeout(500);
  await cmd(page, 'deselect');
  await page.waitForFunction(() => !app.doc.sel);

  // Shape still being edited
  await page.evaluate(() => { app.doc.setActive(app.doc.layers.length - 1); });
  await newLayer(page, 'Bubble');
  await tool(page, 'shape', { shape: 'bubble', shapeDraw: 'both', size: 5, dash: 'solid', fill: 'solid' });
  await color(page, 'primary', '#1d3557'); await color(page, 'secondary', '#ffffff');
  await drag(page, [640, 180], [960, 380]);
  await page.mouse.move(W - 5, H - 5);
  await page.waitForTimeout(200);
  await badges(page, [[page.locator('#options .field').nth(0), 1], [page.locator('#options .field').nth(1), 2], [page.locator('#options .slider').filter({ hasText: 'Size' }), 3],
    [page.locator('#options .field').filter({ hasText: 'Style' }), 4], [page.locator('#options .field').last(), 5], [page.locator('#finish'), 6], [page.locator('#cancel'), 7],
    [page.locator('#colorActions button').first(), 8]]);
  await shot(page, 'shape.png');
  await clearBadges(page);
  await page.keyboard.press('Enter');

  // Text still being edited
  await tool(page, 'text', { font: 'Georgia', fontSize: 40, bold: false, italic: true, align: 'center', fill: 'solid' });
  await page.mouse.click(...await at(page, 800, 225));
  await page.keyboard.type('Wish you\nwere here!');
  await page.waitForTimeout(300);
  await badges(page, [[page.locator('#options .field').nth(0), 1], [page.locator('#options .field').nth(1), 2], [page.locator('#options label').filter({ hasText: 'Bold' }), 3],
    [page.locator('#options .field').filter({ hasText: 'Align' }), 4], [page.locator('#finish'), 5]]);
  await shot(page, 'text.png');
  await clearBadges(page);
  await page.keyboard.press('Control+Enter');

  // Layer properties
  page.evaluate(() => runCmd('layerProps'));
  await page.waitForSelector('dialog[open]');
  const lp = page.locator('dialog[open]');
  await lp.locator('select').selectOption('multiply');
  await page.waitForTimeout(300);
  await badges(page, [[lp.locator('input[type=text]'), 1], [lp.locator('input[type=checkbox]').locator('xpath=..'), 2], [lp.locator('select'), 3],
    [lp.locator('input[type=range]'), 4], [page.locator('#layers li').first().locator('button').first(), 5]]);
  await shot(page, 'layers.png');
  await clearBadges(page);
  await lp.locator('.buttons button').nth(1).click();

  // Phone: three screens side by side
  const ph = await open(browser, { viewport: { width: 440, height: 750 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await scene(ph, png);
  await tool(ph, 'brush');
  const parts = [await ph.screenshot()];
  await ph.click('#menuToggle');
  await ph.locator('#menubar .top > button', { hasText: 'Adjustments' }).click();
  await ph.waitForTimeout(300);
  parts.push(await ph.screenshot());
  await ph.evaluate(() => document.getElementById('menuToggle').click());
  await ph.click('#sheets [data-sheet=layers]');
  await ph.waitForTimeout(300);
  parts.push(await ph.screenshot());

  const strip = await browser.newPage({ viewport: { width: 1323, height: 750 }, deviceScaleFactor: 2 });
  await strip.setContent(`<style>body{margin:0;display:flex;gap:1.5px;background:#888;width:1323px;height:750px}
    img{width:440px;height:750px;display:block}</style>${parts.map(b => `<img src="data:image/png;base64,${b.toString('base64')}">`).join('')}`);
  await strip.waitForTimeout(300);
  await strip.screenshot({ path: path.join(OUT, 'phone.png') });
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
