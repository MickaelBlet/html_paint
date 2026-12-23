'use strict';
/* Adjustments and effects.
 *
 * effectsLib is self-contained: its source is injected into a Web Worker, so it
 * must not use anything defined outside of it. Every entry has the signature
 *   (src: Uint8ClampedArray RGBA, w, h, params, env) => Uint8ClampedArray
 * env = { b: selection bounds, primary, secondary }. */

function effectsLib() {
  const FX = {}, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lum = (r, g, b) => .299 * r + .587 * g + .114 * b;
  const rad = d => d * PI / 180;

  /* ---- helpers ---- */

  /** Per-pixel color function; f(r, g, b, o) writes to o. Alpha is kept. */
  function point(s, f) {
    const d = new Uint8ClampedArray(s), o = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      if (!s[i + 3]) continue;
      f(s[i], s[i + 1], s[i + 2], o);
      d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2];
    }
    return d;
  }
  const lutAll = (s, l) => point(s, (r, g, b, o) => { o[0] = l[r]; o[1] = l[g]; o[2] = l[b]; });

  function premul(s) {
    const f = new Float32Array(s.length);
    for (let i = 0; i < s.length; i += 4) {
      const a = s[i + 3] / 255;
      f[i] = s[i] * a; f[i + 1] = s[i + 1] * a; f[i + 2] = s[i + 2] * a; f[i + 3] = s[i + 3];
    }
    return f;
  }
  function unpremul(f) {
    const d = new Uint8ClampedArray(f.length);
    for (let i = 0; i < f.length; i += 4) {
      const a = f[i + 3];
      if (a <= 0) continue;
      const k = 255 / a;
      d[i] = f[i] * k; d[i + 1] = f[i + 1] * k; d[i + 2] = f[i + 2] * k; d[i + 3] = a;
    }
    return d;
  }

  /** Box blur of `lines` lines of `len` RGBA samples; edges are clamped. */
  function box(a, o, lines, len, lineStep, step, r) {
    const n = 1 / (2 * r + 1);
    for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) {
      const base = l * lineStep + c, last = base + (len - 1) * step;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[base + clamp(k, 0, len - 1) * step];
      for (let i = 0, p = base; i < len; i++, p += step) {
        o[p] = sum * n;
        sum += (i + r + 1 < len ? a[p + (r + 1) * step] : a[last]) - (i - r > 0 ? a[p - r * step] : a[base]);
      }
    }
  }
  /** Gaussian approximation (three box blurs) on premultiplied floats. */
  function blurF(f, w, h, radius) {
    if (radius <= 0) return f;
    const sigma = radius / 2 + .2, ideal = Math.sqrt(12 * sigma * sigma / 3 + 1);
    let lo = Math.floor(ideal); if (!(lo % 2)) lo--;
    const m = Math.round((12 * sigma * sigma - 3 * lo * lo - 12 * lo - 9) / (-4 * lo - 4));
    let a = f, t = new Float32Array(f.length), o = new Float32Array(f.length);
    for (let i = 0; i < 3; i++) {
      const r = ((i < m ? lo : lo + 2) - 1) / 2;
      box(a, t, h, w, w * 4, 4, r);
      box(t, o, w, h, 4, w * 4, r);
      a = o;
    }
    return o;
  }
  const blur = (s, w, h, r) => unpremul(blurF(premul(s), w, h, r));

  function edgeCoord(v, n, mode) {
    if (v >= 0 && v < n) return v;
    if (mode === 'wrap') return ((v % n) + n) % n;
    if (mode === 'reflect') { v = ((v % (2 * n)) + 2 * n) % (2 * n); return v < n ? v : 2 * n - 1 - v; }
    return mode === 'none' ? -1 : v < 0 ? 0 : n - 1;
  }
  /** Add the bilinear premultiplied sample at (x, y) times k to out. */
  function sample(f, w, h, x, y, mode, out, k = 1) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const wt = (i ? fx : 1 - fx) * (j ? fy : 1 - fy) * k;
      if (!wt) continue;
      const xx = edgeCoord(x0 + i, w, mode), yy = edgeCoord(y0 + j, h, mode);
      if (xx < 0 || yy < 0) continue;
      const p = (yy * w + xx) * 4;
      out[0] += f[p] * wt; out[1] += f[p + 1] * wt; out[2] += f[p + 2] * wt; out[3] += f[p + 3] * wt;
    }
  }
  /** Average `n` samples; map(x, y, i, pos) writes the source position to pos. */
  function warp(s, w, h, n, map, mode = 'clamp') {
    const f = premul(s), o = new Float32Array(s.length), pos = [0, 0], c = [0, 0, 0, 0];
    for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
      c[0] = c[1] = c[2] = c[3] = 0;
      for (let i = 0; i < n; i++) { map(x, y, i, pos); sample(f, w, h, pos[0], pos[1], mode, c, 1 / n); }
      o[p] = c[0]; o[p + 1] = c[1]; o[p + 2] = c[2]; o[p + 3] = c[3];
    }
    return unpremul(o);
  }

  function hash(x, y, seed) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177) | 0;
    n = Math.imul(n ^ n >>> 13, 1274126177);
    n = Math.imul(n ^ n >>> 16, 2246822519);
    return ((n ^ n >>> 15) >>> 0) / 4294967296;
  }
  function random(seed) {
    let a = seed * 7919 + 1 | 0;
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function perlin(x, y, seed) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const g = (i, j) => { const a = hash(x0 + i, y0 + j, seed) * 2 * PI; return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j); };
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = g(0, 0) + u * (g(1, 0) - g(0, 0)), b = g(0, 1) + u * (g(1, 1) - g(0, 1));
    return (a + v * (b - a)) * 1.4;
  }
  /** Fractal noise, about -1..1 */
  function fbm(x, y, rough, seed, ridged) {
    let v = 0, amp = 1, tot = 0;
    for (let i = 0; i < 7; i++) {
      const n = perlin(x, y, seed + i);
      v += (ridged ? Math.abs(n) * 2 - 1 : n) * amp;
      tot += amp; amp *= rough;
      if (amp < .02) break;
      x *= 2; y *= 2;
    }
    return v / tot;
  }

  function convolve(s, w, h, k, bias, gray) {
    const d = new Uint8ClampedArray(s);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      let r = bias, g = bias, b = bias;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const c = k[(j + 1) * 3 + i + 1];
        if (!c) continue;
        const q = (clamp(y + j, 0, h - 1) * w + clamp(x + i, 0, w - 1)) * 4;
        r += s[q] * c; g += s[q + 1] * c; b += s[q + 2] * c;
      }
      if (gray) r = g = b = lum(r, g, b);
      d[p] = r; d[p + 1] = g; d[p + 2] = b;
    }
    return d;
  }
  /** 3x3 derivative kernel facing `angle` (degrees). */
  const directional = angle => [-1, 0, 1, -1, 0, 1, -1, 0, 1].map((_, i) => {
    const x = i % 3 - 1, y = (i / 3 | 0) - 1;
    return x || y ? Math.cos(Math.atan2(-y, x) - rad(angle)) : 0;
  });

  /** Slide a (2r+1)^2 window with one 256-bin histogram per channel; f(hist, count, p, c) returns the value. */
  function windowed(s, w, h, r, f) {
    const d = new Uint8ClampedArray(s), H = [0, 1, 2].map(() => new Int32Array(256));
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      let n = 0;
      H.forEach(a => a.fill(0));
      const col = (x, sign) => {
        for (let j = y0; j <= y1; j++) {
          const q = (j * w + x) * 4;
          if (!s[q + 3]) continue;
          H[0][s[q]] += sign; H[1][s[q + 1]] += sign; H[2][s[q + 2]] += sign; n += sign;
        }
      };
      for (let x = 0; x < Math.min(r, w); x++) col(x, 1);
      for (let x = 0; x < w; x++) {
        if (x + r < w) col(x + r, 1);
        if (x - r - 1 >= 0) col(x - r - 1, -1);
        const p = (y * w + x) * 4;
        if (n && s[p + 3]) for (let c = 0; c < 3; c++) d[p + c] = f(H[c], n, p, c);
      }
    }
    return d;
  }

  /** Paint `top` (premultiplied floats) behind the source. */
  function under(s, back) {
    const f = premul(s);
    for (let i = 0; i < f.length; i += 4) {
      const k = 1 - f[i + 3] / 255;
      for (let c = 0; c < 4; c++) f[i + c] += back[i + c] * k;
    }
    return unpremul(f);
  }
  /** Generated image blended over the source with one of a few modes. */
  function generate(s, w, h, blend, f) {
    const d = new Uint8ClampedArray(s), o = [0, 0, 0, 255];
    const B = {
      multiply: (b, t) => b * t / 255, screen: (b, t) => 255 - (255 - b) * (255 - t) / 255,
      overlay: (b, t) => b < 128 ? 2 * b * t / 255 : 255 - 2 * (255 - b) * (255 - t) / 255,
      difference: (b, t) => Math.abs(b - t), additive: (b, t) => b + t,
    }[blend];
    for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
      f(x, y, o);
      if (!B) { d[p] = o[0]; d[p + 1] = o[1]; d[p + 2] = o[2]; d[p + 3] = o[3]; continue; }
      const k = o[3] / 255;
      for (let c = 0; c < 3; c++) d[p + c] = s[p + c] + (B(s[p + c], o[c]) - s[p + c]) * k;
    }
    return d;
  }
  const mixColor = (a, b, t, o) => { o[0] = a.r + (b.r - a.r) * t; o[1] = a.g + (b.g - a.g) * t; o[2] = a.b + (b.b - a.b) * t; o[3] = a.a + (b.a - a.a) * t; };
  const center = (p, b) => [b.x + b.w * (p.cx + 100) / 200 - .5, b.y + b.h * (p.cy + 100) / 200 - .5];

  /* ---- adjustments ---- */

  FX.autoLevel = (s, w, h, p, { b }) => {
    const L = [0, 1, 2].map(c => {
      const H = new Uint32Array(256);
      let n = 0;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
        const q = (y * w + x) * 4;
        if (s[q + 3]) { H[s[q + c]]++; n++; }
      }
      const cut = n * .005;
      let lo = 0, hi = 255;
      for (let t = 0; lo < 255 && (t += H[lo]) <= cut;) lo++;
      for (let t = 0; hi > 0 && (t += H[hi]) <= cut;) hi--;
      return Array.from({ length: 256 }, (_, v) => hi > lo ? (v - lo) * 255 / (hi - lo) : v);
    });
    return point(s, (r, g, bl, o) => { o[0] = L[0][r]; o[1] = L[1][g]; o[2] = L[2][bl]; });
  };
  FX.blackWhite = s => point(s, (r, g, b, o) => { o[0] = o[1] = o[2] = lum(r, g, b); });
  FX.brightnessContrast = (s, w, h, p) => {
    const k = p.contrast < 0 ? 1 + p.contrast / 100 : 1 + Math.pow(p.contrast / 100, 2) * 8 + p.contrast / 100;
    return lutAll(s, Array.from({ length: 256 }, (_, v) => (v - 127.5) * k + 127.5 + p.brightness * 1.275));
  };
  FX.curves = (s, w, h, { curves: { mode, luts } }) => mode === 'rgb'
    ? point(s, (r, g, b, o) => { o[0] = luts[0][r]; o[1] = luts[1][g]; o[2] = luts[2][b]; })
    : point(s, (r, g, b, o) => { const y = lum(r, g, b), d = luts[0][Math.round(y)] - y; o[0] = r + d; o[1] = g + d; o[2] = b + d; });
  FX.exposure = (s, w, h, p) => {
    const k = Math.pow(2, p.exposure);
    return lutAll(s, Array.from({ length: 256 }, (_, v) => 255 * Math.pow(Math.pow(v / 255, 2.2) * k, 1 / 2.2)));
  };
  FX.hueSaturation = (s, w, h, p) => {
    const a = rad(p.hue), c = Math.cos(a), n = Math.sin(a), q = p.saturation / 100, l = p.lightness * 2.55;
    return point(s, (r, g, b, o) => {
      const y = lum(r, g, b), i = .596 * r - .274 * g - .322 * b, j = .211 * r - .523 * g + .312 * b;
      const u = (i * c - j * n) * q, v = (i * n + j * c) * q;
      o[0] = y + .956 * u + .621 * v + l; o[1] = y - .272 * u - .647 * v + l; o[2] = y - 1.106 * u + 1.703 * v + l;
    });
  };
  FX.invert = s => point(s, (r, g, b, o) => { o[0] = 255 - r; o[1] = 255 - g; o[2] = 255 - b; });
  FX.invertAlpha = s => { const d = new Uint8ClampedArray(s); for (let i = 3; i < d.length; i += 4) d[i] = 255 - d[i]; return d; };
  FX.levels = (s, w, h, p) => {
    const L = Array.from({ length: 256 }, (_, v) =>
      p.outLow + Math.pow(clamp((v - p.inLow) / Math.max(1, p.inHigh - p.inLow), 0, 1), 1 / p.gamma) * (p.outHigh - p.outLow));
    const on = c => p.channel === 'rgb' || p.channel === c;
    return point(s, (r, g, b, o) => { o[0] = on('r') ? L[r] : r; o[1] = on('g') ? L[g] : g; o[2] = on('b') ? L[b] : b; });
  };
  FX.posterize = (s, w, h, p) => {
    const l = n => Array.from({ length: 256 }, (_, v) => Math.round(Math.min(n - 1, Math.floor(v * n / 256)) * 255 / (n - 1)));
    const R = l(p.red), G = l(p.green), B = l(p.blue);
    return point(s, (r, g, b, o) => { o[0] = R[r]; o[1] = G[g]; o[2] = B[b]; });
  };
  FX.sepia = (s, w, h, p) => {
    const k = p.intensity / 100;
    return point(s, (r, g, b, o) => {
      const y = lum(r, g, b);
      o[0] = r + (y * 1.2 + 10 - r) * k; o[1] = g + (y * 1.0 + 2 - g) * k; o[2] = b + (y * .78 - b) * k;
    });
  };
  FX.temperature = (s, w, h, p) => point(s, (r, g, b, o) => {
    o[0] = r + p.temperature * .5 + p.tint * .2; o[1] = g - p.tint * .5; o[2] = b - p.temperature * .5 + p.tint * .2;
  });
  FX.shadowsHighlights = (s, w, h, p) => {
    const m = blur(s, w, h, 30), d = new Uint8ClampedArray(s);
    for (let i = 0; i < s.length; i += 4) {
      const y = lum(m[i], m[i + 1], m[i + 2]) / 255;
      const k = Math.pow(2, p.shadows / 50 * Math.pow(1 - y, 3) + p.highlights / 50 * Math.pow(y, 3));
      for (let c = 0; c < 3; c++) d[i + c] = s[i + c] * k;
    }
    return d;
  };
  FX.threshold = (s, w, h, p) => point(s, (r, g, b, o) => { o[0] = o[1] = o[2] = lum(r, g, b) >= p.level ? 255 : 0; });

  /* ---- artistic ---- */

  FX.inkSketch = (s, w, h, p) => {
    const m = blur(s, w, h, 3), d = new Uint8ClampedArray(s), c = p.coloring / 100, gain = .02 + p.ink / 100 * .25;
    for (let i = 0; i < s.length; i += 4) {
      const e = lum(m[i], m[i + 1], m[i + 2]) - lum(s[i], s[i + 1], s[i + 2]);
      const k = clamp(1 - (e - 2) * gain, 0, 1);
      for (let j = 0; j < 3; j++) d[i + j] = (255 + (s[i + j] - 255) * c) * k;
    }
    return d;
  };
  FX.pencilSketch = (s, w, h, p) => {
    const g = FX.blackWhite(s), m = blur(g, w, h, p.tip * 2), e = 1 + (p.range + 20) / 10;
    for (let i = 0; i < s.length; i += 4) g[i] = g[i + 1] = g[i + 2] = 255 * Math.pow(Math.min(1, (g[i] + 1) / (m[i] + 1)), e);
    return g;
  };
  FX.oilPainting = (s, w, h, p) => {
    const d = new Uint8ClampedArray(s), r = p.size, L = p.coarseness, n = new Int32Array(L), R = new Int32Array(L), G = new Int32Array(L), B = new Int32Array(L);
    const I = new Uint8Array(w * h);
    for (let i = 0; i < I.length; i++) I[i] = Math.min(L - 1, lum(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]) * L / 256);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      n.fill(0); R.fill(0); G.fill(0); B.fill(0);
      const col = (x, g) => {
        for (let j = y0; j <= y1; j++) {
          const q = j * w + x, i = I[q];
          if (!s[q * 4 + 3]) continue;
          n[i] += g; R[i] += g * s[q * 4]; G[i] += g * s[q * 4 + 1]; B[i] += g * s[q * 4 + 2];
        }
      };
      for (let x = 0; x < Math.min(r, w); x++) col(x, 1);
      for (let x = 0; x < w; x++) {
        if (x + r < w) col(x + r, 1);
        if (x - r - 1 >= 0) col(x - r - 1, -1);
        let k = 0;
        for (let i = 1; i < L; i++) if (n[i] > n[k]) k = i;
        const q = (y * w + x) * 4;
        if (n[k]) { d[q] = R[k] / n[k]; d[q + 1] = G[k] / n[k]; d[q + 2] = B[k] / n[k]; }
      }
    }
    return d;
  };

  /* ---- blurs ---- */

  FX.gaussianBlur = (s, w, h, p) => blur(s, w, h, p.radius);
  FX.fragment = (s, w, h, p) => warp(s, w, h, p.count, (x, y, i, o) => {
    const a = rad(p.rotation) + i * 2 * PI / p.count;
    o[0] = x + Math.cos(a) * p.distance; o[1] = y - Math.sin(a) * p.distance;
  });
  FX.motionBlur = (s, w, h, p) => {
    const n = p.distance + 1, dx = Math.cos(rad(p.angle)), dy = -Math.sin(rad(p.angle)), c = p.centered ? p.distance / 2 : 0;
    return warp(s, w, h, n, (x, y, i, o) => { o[0] = x + dx * (i - c); o[1] = y + dy * (i - c); });
  };
  FX.radialBlur = (s, w, h, p, { b }) => {
    const [cx, cy] = center(p, b), n = 4 + p.quality * 12;
    const C = [], S = [];
    for (let i = 0; i < n; i++) { const a = rad(p.angle) * (i / (n - 1) - .5); C.push(Math.cos(a)); S.push(Math.sin(a)); }
    return warp(s, w, h, n, (x, y, i, o) => { const u = x - cx, v = y - cy; o[0] = cx + u * C[i] - v * S[i]; o[1] = cy + u * S[i] + v * C[i]; });
  };
  FX.zoomBlur = (s, w, h, p, { b }) => {
    const [cx, cy] = center(p, b), n = 32;
    return warp(s, w, h, n, (x, y, i, o) => { const k = 1 - p.amount / 100 * i / n * .6; o[0] = cx + (x - cx) * k; o[1] = cy + (y - cy) * k; });
  };
  FX.surfaceBlur = (s, w, h, p) => {
    const t = p.threshold;
    return windowed(s, w, h, p.radius, (H, n, q, c) => {
      const v = s[q + c], hi = Math.min(255, v + t);
      let sum = 0, tot = 0;
      for (let i = Math.max(0, v - t); i <= hi; i++) if (H[i]) { const k = H[i] * (t + 1 - Math.abs(i - v)); sum += k * i; tot += k; }
      return tot ? sum / tot : v;
    });
  };
  FX.unfocus = (s, w, h, p) => { // disc kernel via per-row prefix sums
    const f = premul(s), r = p.radius, W = w + 1, P = new Float64Array(W * h * 4), o = new Float32Array(f.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++)
      P[(y * W + x + 1) * 4 + c] = P[(y * W + x) * 4 + c] + f[(y * w + x) * 4 + c];
    const span = [];
    for (let j = -r; j <= r; j++) span.push(Math.floor(Math.sqrt(r * r + r * .8 - j * j)) || 0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = (y * w + x) * 4;
      let n = 0;
      for (let j = Math.max(-r, -y); j <= r && y + j < h; j++) {
        const a = Math.max(0, x - span[j + r]), b = Math.min(w, x + span[j + r] + 1), row = (y + j) * W;
        n += b - a;
        for (let c = 0; c < 4; c++) o[q + c] += P[(row + b) * 4 + c] - P[(row + a) * 4 + c];
      }
      for (let c = 0; c < 4; c++) o[q + c] /= n;
    }
    return unpremul(o);
  };
  FX.median = (s, w, h, p) => windowed(s, w, h, p.radius, (H, n) => {
    const t = Math.max(1, n * p.percentile / 100);
    let i = 0, k = H[0];
    while (k < t && i < 255) k += H[++i];
    return i;
  });

  /* ---- color ---- */

  FX.quantize = (s, w, h, p) => { // median cut
    const H = new Map();
    for (let i = 0; i < s.length; i += 4) if (s[i + 3]) {
      const k = s[i] >> 3 << 10 | s[i + 1] >> 3 << 5 | s[i + 2] >> 3;
      let e = H.get(k);
      if (!e) H.set(k, e = [0, 0, 0, 0]);
      e[0] += s[i]; e[1] += s[i + 1]; e[2] += s[i + 2]; e[3]++;
    }
    const info = list => {
      let best = 0, ch = 0;
      for (let c = 0; c < 3; c++) {
        let a = 256, b = -1;
        for (const e of list) { const v = e[c] / e[3]; if (v < a) a = v; if (v > b) b = v; }
        if (b - a > best) { best = b - a; ch = c; }
      }
      return { list, ch, score: best * Math.sqrt(list.reduce((t, e) => t + e[3], 0)) };
    };
    const boxes = H.size ? [info([...H.values()])] : [];
    while (boxes.length && boxes.length < p.colors) {
      const b = boxes.reduce((a, c) => c.score > a.score ? c : a);
      if (b.list.length < 2 || !b.score) break;
      b.list.sort((x, y) => x[b.ch] / x[3] - y[b.ch] / y[3]);
      const half = b.list.reduce((t, e) => t + e[3], 0) / 2;
      let n = 0, i = 0;
      while (i < b.list.length - 1 && (n += b.list[i][3]) < half) i++;
      i = clamp(i, 1, b.list.length - 1);
      boxes.splice(boxes.indexOf(b), 1, info(b.list.slice(0, i)), info(b.list.slice(i)));
    }
    const pal = boxes.map(({ list }) => { const t = [0, 0, 0, 0]; for (const e of list) for (let c = 0; c < 4; c++) t[c] += e[c]; return [0, 1, 2].map(c => Math.round(t[c] / t[3])); });
    const cache = new Map(), near = (r, g, b) => {
      const k = r << 16 | g << 8 | b;
      let v = cache.get(k);
      if (!v) {
        let m = Infinity;
        for (const q of pal) { const e = (q[0] - r) ** 2 * 2 + (q[1] - g) ** 2 * 4 + (q[2] - b) ** 2 * 3; if (e < m) { m = e; v = q; } }
        cache.set(k, v);
      }
      return v;
    };
    const d = new Uint8ClampedArray(s), E = p.dither / 100, err = new Float32Array(s.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!s[i + 3]) continue;
      const v = [0, 1, 2].map(c => clamp(Math.round(s[i + c] + err[i + c]), 0, 255)), q = near(v[0], v[1], v[2]);
      for (let c = 0; c < 3; c++) {
        d[i + c] = q[c];
        if (!E) continue;
        const e = (v[c] - q[c]) * E / 16;
        if (x + 1 < w) err[i + 4 + c] += e * 7;
        if (y + 1 < h) {
          if (x) err[i + w * 4 - 4 + c] += e * 3;
          err[i + w * 4 + c] += e * 5;
          if (x + 1 < w) err[i + w * 4 + 4 + c] += e;
        }
      }
    }
    return d;
  };

  /* ---- distort ---- */

  FX.bulge = (s, w, h, p, { b }) => {
    const [cx, cy] = center(p, b), R = Math.min(b.w, b.h) / 2;
    return warp(s, w, h, 1, (x, y, i, o) => {
      const u = x - cx, v = y - cy, r = Math.hypot(u, v) / R, k = r < 1 ? 1 - (1 - r) * (1 - r) * p.amount / 100 : 1;
      o[0] = cx + u * k; o[1] = cy + v * k;
    });
  };
  FX.crystalize = (s, w, h, p) => {
    const f = premul(s), Z = p.size, W = Math.ceil(w / Z) + 3, acc = new Float64Array(W * (Math.ceil(h / Z) + 3) * 5), cell = new Int32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = Math.floor(x / Z), gy = Math.floor(y / Z);
      let m = Infinity, k = 0;
      for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
        const e = ((i + hash(i, j, p.seed)) * Z - x) ** 2 + ((j + hash(i, j, p.seed + 99)) * Z - y) ** 2;
        if (e < m) { m = e; k = (j + 1) * W + i + 1; }
      }
      const q = y * w + x;
      cell[q] = k;
      for (let c = 0; c < 4; c++) acc[k * 5 + c] += f[q * 4 + c];
      acc[k * 5 + 4]++;
    }
    for (let q = 0; q < cell.length; q++) for (let c = 0; c < 4; c++) f[q * 4 + c] = acc[cell[q] * 5 + c] / acc[cell[q] * 5 + 4];
    return unpremul(f);
  };
  FX.dents = (s, w, h, p) => warp(s, w, h, 1, (x, y, i, o) => {
    const n = fbm(x / p.scale, y / p.scale, p.roughness / 100, p.seed) * PI * p.turbulence / 5, r = p.refraction / 100 * p.scale;
    o[0] = x + Math.sin(n) * r; o[1] = y + Math.cos(n) * r - r;
  }, 'reflect');
  FX.frostedGlass = (s, w, h, p) => {
    const rnd = random(p.seed), lo = Math.min(p.min, p.max);
    return warp(s, w, h, p.smoothness, (x, y, i, o) => {
      const a = rnd() * 2 * PI, r = lo + (p.max - lo) * rnd();
      o[0] = x + Math.cos(a) * r; o[1] = y + Math.sin(a) * r;
    });
  };
  FX.pixelate = (s, w, h, p, { b }) => {
    const f = premul(s), Z = p.size, ox = b.x % Z, oy = b.y % Z, t = [0, 0, 0, 0];
    for (let y = oy ? oy - Z : 0; y < h; y += Z) for (let x = ox ? ox - Z : 0; x < w; x += Z) {
      const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(w, x + Z), y1 = Math.min(h, y + Z), n = (x1 - x0) * (y1 - y0);
      t.fill(0);
      for (let pass = 0; pass < 2; pass++) for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) for (let c = 0; c < 4; c++) {
        const q = (j * w + i) * 4 + c;
        if (pass) f[q] = t[c] / n; else t[c] += f[q];
      }
    }
    return unpremul(f);
  };
  FX.polarInversion = (s, w, h, p, { b }) => {
    const [cx, cy] = center(p, b), R = Math.min(b.w, b.h) / 2;
    return warp(s, w, h, 1, (x, y, i, o) => {
      const u = x - cx, v = y - cy, k = 1 + (R * R / Math.max(1, u * u + v * v) - 1) * p.amount;
      o[0] = cx + u * k; o[1] = cy + v * k;
    }, p.edge);
  };
  FX.tileReflection = (s, w, h, p) => {
    const S = Math.sin(rad(p.angle)), C = Math.cos(rad(p.angle)), k = PI / p.size, c = p.curvature * Math.abs(p.curvature) / 10, cx = w / 2, cy = h / 2;
    return warp(s, w, h, 1, (x, y, i, o) => {
      let u = C * (x - cx) - S * (y - cy), v = S * (x - cx) + C * (y - cy);
      u += c * Math.tan(u * k); v += c * Math.tan(v * k);
      o[0] = clamp(cx + C * u + S * v, -1e6, 1e6); o[1] = clamp(cy - S * u + C * v, -1e6, 1e6);
    }, 'reflect');
  };
  FX.twist = (s, w, h, p, { b }) => {
    const [cx, cy] = center(p, b), R = Math.min(b.w, b.h) / 2 * p.size;
    return warp(s, w, h, 1, (x, y, i, o) => {
      const u = x - cx, v = y - cy, r = Math.hypot(u, v), t = Math.max(0, 1 - r / R), a = t * t * t * rad(p.amount) * 4;
      o[0] = cx + u * Math.cos(a) - v * Math.sin(a); o[1] = cy + u * Math.sin(a) + v * Math.cos(a);
    });
  };

  /* ---- noise ---- */

  FX.addNoise = (s, w, h, p) => {
    const rnd = random(p.seed), k = p.intensity * 2.55, c = p.saturation / 100, g = () => (rnd() + rnd() + rnd() - 1.5) * k;
    return point(s, (r, gr, b, o) => {
      const on = rnd() * 100 < p.coverage ? 1 : 0, y = g() * on, i = g() * on, j = g() * on, l = g() * on;
      o[0] = r + y + (i - y) * c; o[1] = gr + y + (j - y) * c; o[2] = b + y + (l - y) * c;
    });
  };
  FX.reduceNoise = (s, w, h, p) => {
    const d = FX.median(s, w, h, { radius: p.radius, percentile: 50 }), k = p.strength / 100;
    for (let i = 0; i < d.length; i++) d[i] = s[i] + (d[i] - s[i]) * k;
    return d;
  };

  /* ---- object ---- */

  /** Solid silhouette of the layer: alpha * color, as premultiplied floats. */
  function silhouette(s, w, h, dx, dy, c) {
    const f = new Float32Array(s.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x - dx, v = y - dy;
      if (u < 0 || v < 0 || u >= w || v >= h) continue;
      const a = s[(v * w + u) * 4 + 3], q = (y * w + x) * 4;
      f[q] = c.r * a / 255; f[q + 1] = c.g * a / 255; f[q + 2] = c.b * a / 255; f[q + 3] = a;
    }
    return f;
  }
  FX.dropShadow = (s, w, h, p, env) => {
    const f = blurF(silhouette(s, w, h, p.dx, p.dy, p.color === 'primary' ? env.primary : { r: 0, g: 0, b: 0 }), w, h, p.radius);
    for (let i = 0; i < f.length; i++) f[i] *= p.opacity / 100;
    return under(s, f);
  };
  FX.objectOutline = (s, w, h, p, env) => {
    const r = p.width, o = new Float32Array(s.length), c = env.primary, R = Math.ceil(r) + 1;
    const off = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = clamp(r + .5 - Math.hypot(i, j), 0, 1); if (k) off.push([i, j, k]); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = (y * w + x) * 4, a = s[q + 3];
      if (!a) continue;
      // interior pixels cannot contribute anything their neighbours do not
      if (x && y && x < w - 1 && y < h - 1 && s[q - 1] === 255 && s[q + 7] === 255 && s[q + 3 - w * 4] === 255 && s[q + 3 + w * 4] === 255) { o[q + 3] = 255; continue; }
      for (const [i, j, k] of off) {
        const u = x + i, v = y + j;
        if (u < 0 || v < 0 || u >= w || v >= h) continue;
        const t = (v * w + u) * 4 + 3;
        if (a * k > o[t]) o[t] = a * k;
      }
    }
    for (let i = 0; i < o.length; i += 4) { const a = o[i + 3] / 255; o[i] = c.r * a; o[i + 1] = c.g * a; o[i + 2] = c.b * a; }
    return under(s, o);
  };

  /* ---- photo ---- */

  FX.glow = (s, w, h, p) => {
    const m = FX.brightnessContrast(blur(s, w, h, p.radius), w, h, p), d = new Uint8ClampedArray(s);
    for (let i = 0; i < s.length; i += 4) for (let c = i; c < i + 3; c++) d[c] = 255 - (255 - s[c]) * (255 - m[c]) / 255;
    return d;
  };
  FX.redEye = (s, w, h, p) => point(s, (r, g, b, o) => {
    const m = Math.max(g, b);
    o[0] = r > 50 && r - m > (100 - p.tolerance) * 1.5 ? (g + b) / 2 * p.saturation / 100 + r * .1 : r; o[1] = g; o[2] = b;
  });
  FX.sharpen = (s, w, h, p) => {
    const m = blur(s, w, h, p.radius), d = new Uint8ClampedArray(s), k = p.amount / 50;
    for (let i = 0; i < s.length; i += 4) for (let c = i; c < i + 3; c++) d[c] = s[c] + (s[c] - m[c]) * k;
    return d;
  };
  FX.softenPortrait = (s, w, h, p) => {
    const m = blur(s, w, h, p.softness * 2), d = new Uint8ClampedArray(s), W = p.warmth;
    for (let i = 0; i < s.length; i += 4) for (let c = 0; c < 3; c++) {
      const a = s[i + c], b = m[i + c], ov = a < 128 ? 2 * a * b / 255 : 255 - 2 * (255 - a) * (255 - b) / 255;
      d[i + c] = (a + b + ov) / 3 + p.lighting + (c === 0 ? W : c === 2 ? -W : 0);
    }
    return d;
  };
  FX.vignette = (s, w, h, p, { b }) => {
    const [cx, cy] = center(p, b), R = Math.hypot(b.w, b.h) / 2 * p.radius, d = new Uint8ClampedArray(s);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const t = clamp(Math.hypot(x - cx, y - cy) / R, 0, 1), k = 1 - p.density / 100 * (1 - Math.pow(Math.cos(t * PI / 2), 2));
      d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
    }
    return d;
  };
  FX.rotateZoom = (s, w, h, p, { b }) => {
    const C = Math.cos(rad(p.angle)), S = Math.sin(rad(p.angle)), cx = b.x + b.w / 2 - .5, cy = b.y + b.h / 2 - .5;
    let z = p.zoom || 1;
    if (p.fill) z *= Math.abs(C) + Math.abs(S) * Math.max(w / h, h / w);
    return warp(s, w, h, 1, (x, y, i, o) => {
      const u = (x - cx - (p.x || 0)) / z, v = (y - cy - (p.y || 0)) / z;
      o[0] = cx + u * C - v * S; o[1] = cy + u * S + v * C;
    }, p.edge || 'none');
  };
  FX.straighten = (s, w, h, p, env) => FX.rotateZoom(s, w, h, { angle: p.angle, fill: true, edge: 'clamp' }, env);

  /* ---- render ---- */

  FX.clouds = (s, w, h, p, env) => generate(s, w, h, p.blend, (x, y, o) =>
    mixColor(env.primary, env.secondary, clamp(fbm(x / p.scale, y / p.scale, p.roughness / 100, p.seed) + .5, 0, 1), o));
  FX.turbulence = (s, w, h, p, env) => generate(s, w, h, p.blend, (x, y, o) =>
    mixColor(env.primary, env.secondary, clamp((fbm(x / p.scale, y / p.scale, p.roughness / 100, p.seed, true) + 1) * 1.3, 0, 1), o));

  function fractal(s, w, h, p, env, iter) {
    const { b } = env, k = 3 / Math.min(b.w, b.h) / p.zoom, C = Math.cos(rad(p.angle)), S = Math.sin(rad(p.angle)), q = p.quality;
    return generate(s, w, h, 'normal', (x, y, o) => {
      o[0] = o[1] = o[2] = 0; o[3] = 255;
      for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) {
        const u = (x + (i + .5) / q - b.x - b.w / 2) * k, v = (y + (j + .5) / q - b.y - b.h / 2) * k;
        const n = iter(u * C - v * S, u * S + v * C);
        if (n < 0) continue;
        const t = n * .08 * p.factor;
        o[0] += 255 * (.5 - .5 * Math.cos(t)) / q / q; o[1] += 255 * (.5 - .5 * Math.cos(t * .8 + .4)) / q / q; o[2] += 255 * (.5 - .5 * Math.cos(t * .55 + 1)) / q / q;
      }
    });
  }
  function escape(zx, zy, cx, cy, max) {
    for (let i = 0; i < max; i++) {
      const a = zx * zx, b = zy * zy;
      if (a + b > 64) return i + 1 - Math.log2(Math.log2(a + b) / 2);
      zy = 2 * zx * zy + cy; zx = a - b + cx;
    }
    return -1;
  }
  FX.julia = (s, w, h, p, env) => fractal(s, w, h, p, env, (x, y) => escape(x, y, p.re, p.im, 300));
  FX.mandelbrot = (s, w, h, p, env) => fractal(s, w, h, p, env, (x, y) => escape(0, 0, x + p.re, y + p.im, 600));

  /* ---- stylize ---- */

  FX.edgeDetect = (s, w, h, p) => convolve(s, w, h, directional(p.angle), 0);
  FX.emboss = (s, w, h, p) => convolve(s, w, h, directional(p.angle), 128, true);
  FX.relief = (s, w, h, p) => { const k = directional(p.angle); k[4] = 1; return convolve(s, w, h, k, 0); };
  FX.outline = (s, w, h, p) => windowed(s, w, h, p.thickness, (H, n) => {
    const t = n * (100 - p.intensity) / 200;
    let lo = 0, hi = 255;
    for (let k = H[0]; k <= t && lo < 255;) k += H[++lo];
    for (let k = H[255]; k <= t && hi > 0;) k += H[--hi];
    return 255 - Math.max(0, hi - lo);
  });

  return FX;
}

/* ---- catalogue: parameters are [key, label, min, max, default, step?] or objects ---- */

const CX = ['cx', 'Center X', -100, 100, 0], CY = ['cy', 'Center Y', -100, 100, 0], SEED = ['seed', 'Seed', 0, 255, 0];
const ANGLE = v => ['angle', 'Angle', -180, 180, v];
const pick = (key, label, options, def = Object.keys(options)[0]) => ({ key, label, type: 'select', options, def });
const check = (key, label, def) => ({ key, label, type: 'check', def });
const RENDER_BLEND = pick('blend', 'Blend mode', { normal: 'Normal', multiply: 'Multiply', additive: 'Additive', overlay: 'Overlay', difference: 'Difference', screen: 'Screen' });
const EDGES = pick('edge', 'Edges', { none: 'Transparent', clamp: 'Clamp', wrap: 'Wrap', reflect: 'Reflect' });

const EFFECTS = {
  Adjustments: {
    autoLevel: ['Auto-Level'], blackWhite: ['Black and White'],
    brightnessContrast: ['Brightness / Contrast', ['brightness', 'Brightness', -100, 100, 0], ['contrast', 'Contrast', -100, 100, 0]],
    curves: ['Curves', { key: 'curves', type: 'curves' }],
    exposure: ['Exposure', ['exposure', 'Exposure', -4, 4, 0, .05]],
    hueSaturation: ['Hue / Saturation', ['hue', 'Hue', -180, 180, 0], ['saturation', 'Saturation', 0, 200, 100], ['lightness', 'Lightness', -100, 100, 0]],
    invert: ['Invert Colors'], invertAlpha: ['Invert Alpha'],
    levels: ['Levels', { type: 'histogram' }, pick('channel', 'Channel', { rgb: 'RGB', r: 'Red', g: 'Green', b: 'Blue' }),
      ['inLow', 'Input black', 0, 254, 0], ['inHigh', 'Input white', 1, 255, 255], ['gamma', 'Gamma', .1, 5, 1, .05], ['outLow', 'Output black', 0, 255, 0], ['outHigh', 'Output white', 0, 255, 255]],
    posterize: ['Posterize', ['red', 'Red', 2, 64, 8], ['green', 'Green', 2, 64, 8], ['blue', 'Blue', 2, 64, 8]],
    sepia: ['Sepia', ['intensity', 'Intensity', 0, 100, 100]],
    shadowsHighlights: ['Shadows / Highlights', ['shadows', 'Shadows', -100, 100, 0], ['highlights', 'Highlights', -100, 100, 0]],
    temperature: ['Temperature / Tint', ['temperature', 'Temperature', -100, 100, 0], ['tint', 'Tint', -100, 100, 0]],
    threshold: ['Threshold', ['level', 'Level', 0, 255, 128]],
  },
  Artistic: {
    inkSketch: ['Ink Sketch', ['ink', 'Ink outline', 0, 99, 50], ['coloring', 'Coloring', 0, 100, 50]],
    oilPainting: ['Oil Painting', ['size', 'Brush size', 1, 12, 3], ['coarseness', 'Coarseness', 3, 255, 50]],
    pencilSketch: ['Pencil Sketch', ['tip', 'Pencil tip size', 1, 20, 2], ['range', 'Range', -20, 20, 0]],
  },
  Blurs: {
    fragment: ['Fragment', ['count', 'Fragment count', 2, 50, 4], ['distance', 'Distance', 0, 100, 8], ['rotation', 'Rotation', -180, 180, 0]],
    gaussianBlur: ['Gaussian Blur', ['radius', 'Radius', 0, 200, 4]],
    median: ['Median Blur', ['radius', 'Radius', 1, 60, 5], ['percentile', 'Percentile', 0, 100, 50]],
    motionBlur: ['Motion Blur', ANGLE(25), check('centered', 'Centered', true), ['distance', 'Distance', 1, 200, 10]],
    radialBlur: ['Radial Blur', ['angle', 'Angle', 0, 360, 4], CX, CY, ['quality', 'Quality', 1, 5, 2]],
    surfaceBlur: ['Surface Blur', ['radius', 'Radius', 1, 60, 6], ['threshold', 'Threshold', 1, 100, 15]],
    unfocus: ['Unfocus', ['radius', 'Radius', 1, 100, 4]],
    zoomBlur: ['Zoom Blur', ['amount', 'Zoom amount', 0, 100, 10], CX, CY],
  },
  Color: { quantize: ['Quantize', ['colors', 'Colors', 2, 256, 16], ['dither', 'Dithering', 0, 100, 0]] },
  Distort: {
    bulge: ['Bulge', ['amount', 'Bulge', -200, 100, 45], CX, CY],
    crystalize: ['Crystalize', ['size', 'Cell size', 2, 200, 8], SEED],
    dents: ['Dents', ['scale', 'Scale', 1, 200, 25], ['refraction', 'Refraction', 0, 200, 50], ['roughness', 'Roughness', 0, 100, 10], ['turbulence', 'Tension', 0, 100, 10], SEED],
    frostedGlass: ['Frosted Glass', ['max', 'Maximum scatter radius', 0, 200, 3], ['min', 'Minimum scatter radius', 0, 200, 0], ['smoothness', 'Smoothness', 1, 8, 2], SEED],
    pixelate: ['Pixelate', ['size', 'Cell size', 1, 100, 8]],
    polarInversion: ['Polar Inversion', ['amount', 'Amount', -4, 4, 1, .05], CX, CY, pick('edge', 'Edges', { reflect: 'Reflect', wrap: 'Wrap', clamp: 'Clamp' })],
    tileReflection: ['Tile Reflection', ANGLE(30), ['size', 'Tile size', 1, 800, 40], ['curvature', 'Curvature', -100, 100, 8]],
    twist: ['Twist', ['amount', 'Amount', -200, 200, 30], ['size', 'Size', .01, 2, 1, .01], CX, CY],
  },
  Noise: {
    addNoise: ['Add Noise', ['intensity', 'Intensity', 0, 100, 25], ['saturation', 'Color saturation', 0, 100, 100], ['coverage', 'Coverage', 0, 100, 100], SEED],
    reduceNoise: ['Reduce Noise', ['radius', 'Radius', 1, 30, 3], ['strength', 'Strength', 0, 100, 40]],
  },
  Object: {
    dropShadow: ['Drop Shadow', ['dx', 'Offset X', -100, 100, 6], ['dy', 'Offset Y', -100, 100, 6], ['radius', 'Blur radius', 0, 100, 8], ['opacity', 'Opacity', 0, 100, 60], pick('color', 'Color', { black: 'Black', primary: 'Primary color' })],
    objectOutline: ['Object Outline', ['width', 'Width', 1, 30, 3]],
  },
  Photo: {
    glow: ['Glow', ['radius', 'Radius', 1, 50, 6], ['brightness', 'Brightness', -100, 100, 10], ['contrast', 'Contrast', -100, 100, 10]],
    redEye: ['Red Eye Removal', ['tolerance', 'Tolerance', 0, 100, 70], ['saturation', 'Saturation', 0, 100, 90]],
    sharpen: ['Sharpen', ['amount', 'Amount', 1, 200, 40], ['radius', 'Radius', 1, 20, 2]],
    softenPortrait: ['Soften Portrait', ['softness', 'Softness', 0, 10, 5], ['lighting', 'Lighting', -20, 20, 0], ['warmth', 'Warmth', 0, 20, 10]],
    straighten: ['Straighten', ['angle', 'Angle', -45, 45, 0, .1]],
    vignette: ['Vignette', ['radius', 'Radius', .1, 4, 1.2, .05], ['density', 'Density', 0, 100, 100], CX, CY],
  },
  Render: {
    clouds: ['Clouds', ['scale', 'Scale', 2, 1000, 250], ['roughness', 'Roughness', 0, 100, 50], RENDER_BLEND, SEED],
    julia: ['Julia Fractal', ['factor', 'Factor', 1, 10, 4], ['zoom', 'Zoom', .1, 50, 1, .1], ['re', 'Real', -2, 2, -.8, .001], ['im', 'Imaginary', -2, 2, .156, .001], ANGLE(0), ['quality', 'Quality', 1, 4, 2]],
    mandelbrot: ['Mandelbrot Fractal', ['factor', 'Factor', 1, 10, 3], ['zoom', 'Zoom', .1, 1000, 1, .1], ['re', 'Center real', -2, 2, -.6, .0001], ['im', 'Center imaginary', -2, 2, 0, .0001], ANGLE(0), ['quality', 'Quality', 1, 4, 2]],
    turbulence: ['Turbulence', ['scale', 'Scale', 2, 1000, 150], ['roughness', 'Roughness', 0, 100, 50], RENDER_BLEND, SEED],
  },
  Stylize: {
    edgeDetect: ['Edge Detect', ANGLE(45)], emboss: ['Emboss', ANGLE(45)],
    outline: ['Outline', ['thickness', 'Thickness', 1, 50, 3], ['intensity', 'Intensity', 0, 100, 50]],
    relief: ['Relief', ANGLE(45)],
  },
  Layer: { // reached from the Layers menu
    rotateZoom: ['Rotate / Zoom Layer', ANGLE(0), ['zoom', 'Zoom', .05, 8, 1, .01], ['x', 'Pan X', -2000, 2000, 0], ['y', 'Pan Y', -2000, 2000, 0], EDGES],
  },
};
const EFFECT_BY_ID = Object.assign({}, ...Object.values(EFFECTS));

/* ---- worker runner: one job at a time ---- */

const fxRunner = {
  worker: null, job: null, local: null,
  run(id, params, img, env) {
    this.abort();
    if (this.worker === null) {
      try {
        const src = `const FX=(${effectsLib})();onmessage=({data:m})=>{try{const r=FX[m.id](m.data,m.w,m.h,m.params,m.env);postMessage({r},[r.buffer])}catch(e){postMessage({error:String(e)})}}`;
        this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      } catch { this.worker = false; }
    }
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        this.local ||= effectsLib();
        return resolve(this.local[id](img.data, img.width, img.height, params, env));
      }
      this.job = reject;
      this.worker.onmessage = ({ data }) => { this.job = null; data.error ? reject(new Error(data.error)) : resolve(data.r); };
      this.worker.onerror = e => { this.job = null; reject(new Error(e.message)); };
      this.worker.postMessage({ id, params, env, w: img.width, h: img.height, data: img.data });
    });
  },
  abort() {
    if (!this.job) return;
    this.worker.terminate();
    this.worker = null;
    this.job(new DOMException('Cancelled', 'AbortError'));
    this.job = null;
  },
};
