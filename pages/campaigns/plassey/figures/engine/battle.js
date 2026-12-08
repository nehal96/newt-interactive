/* The battle diorama: geography from the book, the painted ground, the armies and the nine steps. */
import { C45, clamp, lerp, sstep, rnd, setSeed, SUNV, cr, segDist, vnoise, fbm, texture } from './core';

/* the diorama: real kilometres (east, north) squeezed to 45 sprite-metres per km, north up the screen */
const KM = 45, E0 = .6, N0 = .7;
const K = (E, N) => [((E - E0) - (N - N0)) * C45 * KM, (-(E - E0) - (N - N0)) * C45 * KM];
const KI = (x, z) => [E0 + (x - z) / (2 * C45 * KM), N0 - (x + z) / (2 * C45 * KM)];
const EXT = 90, PXM = 18, TS = EXT * 2 * PXM, LRM = 2, LN = EXT * 2 * LRM;
const kp = a => a.map(p => K(p[0], p[1]));

/* ================= geography (from the book, in km) ================= */
const RIVER = cr(kp([[-0.55, -3.4], [-0.5, -2.4], [-0.35, -1.4], [-0.3, -0.6], [-0.5, -0.15], [-0.82, 0.1], [-1.0, 0.42], [-0.92, 0.75], [-0.62, 0.92], [-0.38, 1.25], [-0.42, 1.9], [-0.55, 2.7], [-0.7, 3.5]]), 18);
const LODGE = K(-0.47, 0.36), ROYAL = K(0.8, 2.05), TANK = K(0.16, 0.84), VILL = K(0.15, -0.72), GC = K(0.12, -0.04);
const BANK = kp([[-0.28, 0.22], [0.15, 0.23], [0.53, 0.21], [0.56, -0.22]]);
const TRENCH = cr(kp([[-0.27, 1.38], [0.2, 1.44], [0.7, 1.47], [1.3, 1.32], [1.78, 0.92]]), 8);
const DITCH = TRENCH.map(p => [p[0] + 1.9, p[1] + 1.9]);
const ROAD = cr(kp([[-0.42, 0.26], [-0.3, -0.25], [-0.05, -0.58], [0.15, -0.72], [0.6, -0.95], [1.3, -1.05], [2.2, -1.35]]), 10);
const MOUNDS = [[K(0.04, 0.96), 4.5, 1.5], [K(0.31, 0.99), 5, 1.7], [VILL, 11, 1.1], [K(-0.55, 0.4), 10, .9]];
const inGrove = (x, z, m = 0) => { const [E, N] = KI(x, z); return E > -0.25 - m && E < 0.5 + m && N > -0.2 - m && N < 0.17 + m; };
const inCamp = (x, z, m = 0) => { const [E, N] = KI(x, z); return E > -0.12 - m && E < 1.62 + m && N > 1.56 - m && N < 2.4 + m; };
const inField = (x, z) => { const [E, N] = KI(x, z); return E > -0.35 && E < 2.0 && N > -0.15 && N < 1.62; };
function heightAt(x, z) {
  let h = 0; for (const [p, r, hh] of MOUNDS) { const d = Math.hypot(x - p[0], z - p[1]) / r; if (d < 1) h += hh * (1 - d * d) ** 1.5; }
  h += 2.0 * Math.exp(-((segDist(TRENCH, x, z) / 1.35) ** 2)) - 1.0 * Math.exp(-((segDist(DITCH, x, z) / 1.0) ** 2)) + 1.3 * Math.exp(-((segDist(BANK, x, z) / 1.0) ** 2));
  return h;
}

/* ================= terrain painter ================= */
function paintTerrain() {
  const cv = document.createElement('canvas'); cv.width = cv.height = TS; const g = cv.getContext('2d');
  const P = (x, z) => [(x + EXT) * PXM, (z + EXT) * PXM];
  const tex = { grass: texture(3, '#5c7a30', '#86a24a', { clump: .14, blades: 1100 }), grove: texture(5, '#425a24', '#5b7430', { clump: .12, litter: 900 }), trample: texture(7, '#857a46', '#a2955a', { pebbles: 260, blades: 300 }), dirt: texture(11, '#8b6a40', '#b08b58', { pebbles: 700 }), sand: texture(13, '#c4aa74', '#dcc690', { ripple: 1, grain: .08 }), shallow: texture(17, '#4a879c', '#64a1b3', { grain: .05 }), deep: texture(19, '#2a5a80', '#3a6d93', { grain: .04 }) };
  const pat = k => g.createPattern(tex[k], 'repeat');
  const nj = vnoise(23), nlf = vnoise(29), nh = vnoise(31);
  const F = {}; for (const k of ['grove', 'trample', 'dirt', 'sand', 'shallow', 'deep', 'edge']) F[k] = new Float32Array(LN * LN);
  const H = new Float32Array(LN * LN), farm = new Uint8Array(LN * LN), water = [];
  for (let j = 0; j < LN; j++) for (let i = 0; i < LN; i++) {
    const x = (i + .5) / LRM - EXT, z = (j + .5) / LRM - EXT, q = j * LN + i;
    const jit = (fbm(nj, x / 3.5, z / 3.5, 3) - .5) * 2.6, jit2 = (fbm(nj, x / 1.6 + 40, z / 1.6, 2) - .5) * 1.4;
    const dR = Math.min(segDist(RIVER, x, z), Math.hypot(x - TANK[0], z - TANK[1]) * 1.7 - 1.5);
    F.deep[q] = sstep(3.9, 3.1, dR + jit2 * .4); F.shallow[q] = sstep(5.8, 5.0, dR + jit2 * .5); F.sand[q] = sstep(8.0, 6.9, dR + jit2);
    const dRoad = segDist(ROAD, x, z), dT = segDist(TRENCH, x, z), dB = segDist(BANK, x, z);
    F.dirt[q] = Math.max(sstep(1.9, 1.2, dRoad + jit2 * .4), sstep(10, 7.5, Math.hypot(x - VILL[0], z - VILL[1]) + jit), sstep(9.5, 7, Math.hypot(x - LODGE[0], z - LODGE[1]) + jit), sstep(2.6, 1.4, dT + jit2 * .5), sstep(3.3, 2.2, segDist(DITCH, x, z) + jit2 * .5) * .8, sstep(2.0, 1.1, dB + jit2 * .4));
    F.grove[q] = inGrove(x, z, .03) ? 1 : 0;
    if (!F.grove[q]) { const [E, N] = KI(x, z); const dx = Math.max(-0.28 - E, E - 0.53, 0), dz = Math.max(-0.23 - N, N - 0.2, 0); F.grove[q] = sstep(.06, 0, Math.hypot(dx, dz) + jit * .01); }
    F.trample[q] = Math.max(inCamp(x, z) ? 1 : sstep(.06, 0, (() => { const [E, N] = KI(x, z); return Math.hypot(Math.max(-0.12 - E, E - 1.62, 0), Math.max(1.56 - N, N - 2.4, 0)); })() + jit * .01), inField(x, z) ? .45 + (fbm(nj, x / 7, z / 7, 2) - .5) * .9 : 0);
    F.edge[q] = 1 - sstep(EXT - 8, EXT - .8, Math.max(Math.abs(x), Math.abs(z)) + jit * .9);
    H[q] = heightAt(x, z) + (fbm(nh, x / 11, z / 11, 3) - .5) * .8 - sstep(8.5, 4.5, dR) * 1.0 + sstep(2.0, 1.0, dRoad) * .25;
    if (F.shallow[q] > .7) water.push([x, z]);
  }
  const plotOK = (x, z) => { for (const [ox, oz] of [[0, 0], [-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]]) { const px = x + ox, pz = z + oz; if (segDist(RIVER, px, pz) < 10.5 || Math.hypot(px - TANK[0], pz - TANK[1]) < 8) return false; if (segDist(ROAD, px, pz) < 2.6 || segDist(TRENCH, px, pz) < 5 || segDist(BANK, px, pz) < 4) return false; if (Math.hypot(px - VILL[0], pz - VILL[1]) < 13 || Math.hypot(px - LODGE[0], pz - LODGE[1]) < 12 || inCamp(px, pz, .08) || inGrove(px, pz, .08) || inField(px, pz)) return false; for (const [p, r] of MOUNDS) if (Math.hypot(px - p[0], pz - p[1]) < r + 1.5) return false; if (Math.max(Math.abs(px), Math.abs(pz)) > EXT - 3) return false; } return true; };
  const plots = []; setSeed(41);
  for (let gx = -EXT; gx < EXT; gx += 9) for (let gz = -EXT; gz < EXT; gz += 9) { if (plotOK(gx + 4.5, gz + 4.5)) { const r = rnd(); plots.push([gx + .55, gz + .55, 7.9, r < .36 ? 'young' : r < .62 ? 'flooded' : r < .84 ? 'ripe' : 'stubble', rnd() < .5]); } }
  for (const p of plots) for (let z = p[1]; z < p[1] + p[2]; z += .5) for (let x = p[0]; x < p[0] + p[2]; x += .5) { const i = Math.floor((x + EXT) * LRM), j = Math.floor((z + EXT) * LRM); if (i >= 0 && j >= 0 && i < LN && j < LN) farm[j * LN + i] = 1; }
  g.fillStyle = pat('grass'); g.fillRect(0, 0, TS, TS);
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = TS; const tg = tmp.getContext('2d');
  const maskCv = document.createElement('canvas'); maskCv.width = maskCv.height = LN; const mg = maskCv.getContext('2d'); const mid = mg.createImageData(LN, LN);
  const layer = k => { const a = F[k]; for (let q = 0; q < a.length; q++) { mid.data[q * 4] = mid.data[q * 4 + 1] = mid.data[q * 4 + 2] = 255; mid.data[q * 4 + 3] = clamp(a[q], 0, 1) * 255; } mg.putImageData(mid, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, TS, TS); tg.fillStyle = pat(k); tg.fillRect(0, 0, TS, TS); tg.globalCompositeOperation = 'destination-in'; tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'high'; tg.drawImage(maskCv, 0, 0, TS, TS); g.drawImage(tmp, 0, 0); };
  layer('grove'); layer('trample'); layer('dirt');
  const FC = { young: ['#7fa443', '#97b955', 'rgba(52,80,22,.55)'], flooded: ['#6e9893', '#7fa8a0', 'rgba(64,110,40,.75)'], ripe: ['#c4ab52', '#d6bf66', 'rgba(140,110,40,.5)'], stubble: ['#a68f5a', '#b49d66', 'rgba(110,88,50,.55)'] };
  for (const [x0, z0, w, kind, alongX] of plots) {
    const [a, b] = P(x0, z0), s = w * PXM, c = FC[kind];
    const gr = g.createLinearGradient(a, b, a + s, b + s); gr.addColorStop(0, c[1]); gr.addColorStop(1, c[0]); g.fillStyle = gr; g.fillRect(a, b, s, s);
    g.save(); g.beginPath(); g.rect(a, b, s, s); g.clip(); g.strokeStyle = c[2]; g.lineWidth = kind === 'flooded' ? 1.6 : 2.4;
    if (kind === 'flooded') g.setLineDash([3, 3]); else if (kind === 'stubble') g.setLineDash([2, 3]);
    g.beginPath(); for (let t = 5; t < s; t += 9) { if (alongX) { g.moveTo(a, b + t); g.lineTo(a + s, b + t); } else { g.moveTo(a + t, b); g.lineTo(a + t, b + s); } } g.stroke(); g.setLineDash([]);
    if (kind === 'flooded') { g.strokeStyle = 'rgba(235,245,240,.35)'; g.lineWidth = 1.6; for (let k = 0; k < 6; k++) { const u = a + rnd() * s, v = b + rnd() * s; g.beginPath(); g.moveTo(u, v); g.lineTo(u + 14 + rnd() * 20, v + 14 + rnd() * 20); g.stroke(); } }
    g.restore();
    const bw = .45 * PXM; g.fillStyle = '#a98c5c'; g.fillRect(a - bw, b - bw, s + 2 * bw, bw); g.fillRect(a - bw, b + s, s + 2 * bw, bw); g.fillRect(a - bw, b, bw, s); g.fillRect(a + s, b, bw, s);
    g.fillStyle = 'rgba(255,240,200,.35)'; g.fillRect(a - bw, b - bw, bw * .45, s + 2 * bw); g.fillStyle = 'rgba(50,35,15,.35)'; g.fillRect(a + s, b - bw, bw * .5, s + 2 * bw); g.fillRect(a - bw, b + s + bw * .55, s + 2 * bw, bw * .45);
  }
  layer('sand'); layer('shallow'); layer('deep');
  setSeed(77); g.fillStyle = 'rgba(240,248,245,.32)';
  for (let i = 1; i < RIVER.length - 1; i++) { const [x, z] = RIVER[i], dx = RIVER[i + 1][0] - RIVER[i - 1][0], dz = RIVER[i + 1][1] - RIVER[i - 1][1], l = Math.hypot(dx, dz) || 1; for (const sd of [-1, 1]) { if (rnd() < .25) continue; const off = 5.25 + (rnd() - .5) * .5, [u, v] = P(x - dz / l * off * sd, z + dx / l * off * sd); g.beginPath(); g.ellipse(u, v, 8 + rnd() * 11, 2.5, Math.atan2(dz, dx), 0, 7); g.fill(); } }
  { const id = mg.createImageData(LN, LN), d = id.data, e = 1 / LRM;
    for (let j = 0; j < LN; j++) for (let i = 0; i < LN; i++) { const q = j * LN + i; const hx = (H[j * LN + Math.min(LN - 1, i + 1)] - H[j * LN + Math.max(0, i - 1)]) / (2 * e), hz = (H[Math.min(LN - 1, j + 1) * LN + i] - H[Math.max(0, j - 1) * LN + i]) / (2 * e); const n = [-hx, 1, -hz], l = Math.hypot(...n); const sh = (n[0] * SUNV[0] + n[1] * SUNV[1] + n[2] * SUNV[2]) / l / SUNV[1]; const lf = fbm(nlf, i / LRM / 18, j / LRM / 18, 3) - .5; const b = (sh - 1) * 2.4 + lf * .22;
      if (b > 0) { d[q * 4] = 255; d[q * 4 + 1] = 248; d[q * 4 + 2] = 220; d[q * 4 + 3] = Math.min(.5, b) * 255; } else { d[q * 4] = 30; d[q * 4 + 1] = 22; d[q * 4 + 2] = 8; d[q * 4 + 3] = Math.min(.6, -b) * 255; } }
    mg.putImageData(id, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(maskCv, 0, 0, TS, TS); }
  { // earthworks: painted as banks with a sunlit face, a shaded face, a crest and a cast shadow
    const SH = [SUNV[0], SUNV[2]], sl = Math.hypot(...SH); SH[0] /= sl; SH[1] /= sl;
    const norms = pts => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
    const off = (pts, ns, f) => pts.map((p, i) => { const d = f(p, ns[i]); return [p[0] + ns[i][0] * d, p[1] + ns[i][1] * d]; });
    const sunSide = (n) => Math.sign(n[0] * SH[0] + n[1] * SH[1]) || 1;
    const nw = vnoise(67);
    const dens = pts => { const o = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .6)); for (let k = 1; k <= n; k++) o.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } return o; };
    // stroke segment by segment so the width can wander like dug earth
    const line = (pts, w, col, wob = .25) => { g.strokeStyle = col; g.lineCap = 'round'; for (let i = 1; i < pts.length; i++) { const [u0, v0] = P(...pts[i - 1]), [u1, v1] = P(...pts[i]); const k = 1 + (fbm(nw, pts[i][0] / 4, pts[i][1] / 4, 3) - .5) * wob * 2; g.lineWidth = w * k * PXM; g.beginPath(); g.moveTo(u0, v0); g.lineTo(u1, v1); g.stroke(); } };
    const rampart = (pts0, W, ditch) => {
      const pts = dens(pts0), ns = norms(pts);
      if (ditch) { const towards = (p, n) => Math.sign(n[0] * (GC[0] - p[0]) + n[1] * (GC[1] - p[1])) || 1; const dp = off(pts, ns, (p, n) => towards(p, n) * (W * .5 + 1.6)); line(dp, 2.1, 'rgba(92,70,40,.9)', .35); line(dp, 1.25, '#3d3020', .45); line(off(dp, ns, (p, n) => -sunSide(n) * .2), .3, 'rgba(140,165,160,.45)', .6); }
      line(off(pts, ns, (p, n) => -sunSide(n) * (W * .55)), W * .95, 'rgba(25,18,8,.28)', .3);
      line(pts, W, '#87673d');
      line(off(pts, ns, (p, n) => sunSide(n) * W * .22), W * .42, 'rgba(190,156,104,.95)', .45);
      line(off(pts, ns, (p, n) => -sunSide(n) * W * .26), W * .4, 'rgba(84,62,34,.95)', .45);
      line(pts, W * .1, 'rgba(214,190,140,.8)', .8);
      setSeed(61); for (const p of pts) { if (rnd() < .5) continue; const [u, v] = P(p[0] + (rnd() - .5) * W * .9, p[1] + (rnd() - .5) * W * .9); g.fillStyle = rnd() < .5 ? 'rgba(56,40,20,.55)' : 'rgba(232,212,168,.5)'; g.beginPath(); g.arc(u, v, .8 + rnd() * 1.6, 0, 7); g.fill(); if (rnd() < .25) { g.strokeStyle = 'rgba(60,90,30,.6)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(u, v); g.lineTo(u - 1.5, v - 4); g.moveTo(u, v); g.lineTo(u + 1.5, v - 4); g.stroke(); } }
    };
    rampart(TRENCH, 3.0, true);
    rampart(cr(BANK, 8), 2.2, false);
  }
  setSeed(91);
  for (let i = 0; i < 36000; i++) { const x = -EXT + rnd() * EXT * 2, z = -EXT + rnd() * EXT * 2, q = Math.floor((z + EXT) * LRM) * LN + Math.floor((x + EXT) * LRM); if (farm[q] || F.dirt[q] > .3 || F.sand[q] > .3 || F.trample[q] > .5) continue; const [u, v] = P(x, z); g.strokeStyle = rnd() < .55 ? 'rgba(42,66,18,.7)' : 'rgba(150,175,80,.6)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(u, v); g.lineTo(u - 1.6, v - 4); g.moveTo(u, v); g.lineTo(u + .8, v - 5); g.moveTo(u, v); g.lineTo(u + 2.4, v - 3.2); g.stroke(); }
  for (let i = 0; i < 1500; i++) { const x = -EXT + rnd() * EXT * 2, z = -EXT + rnd() * EXT * 2, q = Math.floor((z + EXT) * LRM) * LN + Math.floor((x + EXT) * LRM); if (farm[q] || F.dirt[q] > .3 || F.sand[q] > .3 || F.grove[q] > .5 || F.trample[q] > .4) continue; const [u, v] = P(x, z); g.fillStyle = rnd() < .6 ? '#ead25a' : '#f4efe2'; g.beginPath(); g.arc(u, v, 1.3, 0, 7); g.fill(); }
  { const id = mg.createImageData(LN, LN); for (let q = 0; q < LN * LN; q++) id.data[q * 4 + 3] = F.edge[q] * 255; mg.putImageData(id, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(maskCv, 0, 0, TS, TS); g.globalCompositeOperation = 'source-over'; }
  tmp.width = tmp.height = 1;
  const fld = (k, x, z) => { const i = Math.floor((x + EXT) * LRM), j = Math.floor((z + EXT) * LRM); return i < 0 || j < 0 || i >= LN || j >= LN ? 0 : F[k][j * LN + i]; };
  const isFarm = (x, z) => { const i = Math.floor((x + EXT) * LRM), j = Math.floor((z + EXT) * LRM); return i < 0 || j < 0 || i >= LN || j >= LN ? 1 : farm[j * LN + i]; };
  return { cv, water, plots, fld, isFarm };
}

/* ================= armies (positions in km, per step) ================= */
// state: idle | fire | charge | rout ; [E, N, state, alpha, disorder]
const FORMS = [
  { id: 'ce', side: 'C', spr: 'euro', n: 6, cols: 3, k: { 0: [0.12, -0.02], 2: [0.18, 0.30], 3: [0.18, 0.14], 5: [0.18, 0.14], 6: [0.18, 0.14, 'fire'], 7: [0.22, 0.14, 'fire'], 8: [0.36, 0.86, 'fire'] } },
  { id: 'cg', side: 'C', spr: 'euro', n: 2, cols: 2, k: { 0: [0.02, 0.0], 2: [0.02, 0.30], 3: [0.03, 0.14], 5: [0.03, 0.14], 6: [0.03, 0.14, 'fire'], 7: [0.1, 0.76, 'fire'], 8: [0.24, 1.2, 'fire'] } },
  { id: 'cs1', side: 'C', spr: 'sepoy', n: 11, cols: 6, k: { 0: [-0.12, -0.06], 2: [-0.18, 0.27], 3: [-0.16, 0.13], 5: [-0.16, 0.13], 6: [-0.16, 0.13, 'fire'], 8: [0.0, 0.96, 'fire'] } },
  { id: 'cs2', side: 'C', spr: 'sepoy', n: 7, cols: 4, k: { 0: [0.36, -0.06], 2: [0.47, 0.27], 3: [0.43, 0.13], 5: [0.43, 0.13], 6: [0.43, 0.13, 'fire'], 8: [0.72, 0.82, 'fire'] } },
  { id: 'cs3', side: 'C', spr: 'sepoy', n: 4, cols: 4, k: { 0: [0.24, -0.1], 2: [0.32, 0.24], 3: [0.3, 0.1], 5: [0.3, 0.1], 6: [0.3, 0.1, 'fire'], 7: [0.24, 0.70, 'fire'], 8: [0.4, 1.22, 'fire'] } },
  { id: 'ck', side: 'C', spr: 'cgun', n: 6, cols: 6, k: { 0: [0.15, -0.13], 2: [0.18, 0.37], 3: [0.18, 0.18], 5: [0.18, 0.18], 6: [0.18, 0.18, 'fire'], 8: [0.26, 0.6] } },
  { id: 'ck2', side: 'C', spr: 'cgun', n: 2, cols: 2, k: { 0: [0.0, -0.13], 2: [0.0, 0.37], 3: [0.02, 0.18], 5: [0.02, 0.18], 6: [0.02, 0.18, 'fire'], 7: [0.14, 0.84, 'fire'], 8: [0.14, 0.86] } },
  { id: 'fr', side: 'F', spr: 'cgun', n: 4, cols: 4, k: { 0: [0.05, 1.7], 2: [0.16, 0.9], 3: [0.16, 0.9, 'fire'], 4: [0.16, 0.9, 'fire'], 5: [0.16, 0.9], 7: [0.32, 1.3], 8: [0.32, 1.3] } },
  { id: 'mm', side: 'N', spr: 'ninf', n: 100, cols: 12, dead: { 8: [0, 1] }, k: { 0: [0.3, 1.92], 2: [0.55, 1.04], 7: [0.64, 1.32, 'idle', 1, .35], 8: [0.78, 2.7, 'rout', 1, 1] } },
  { id: 'mmc', side: 'N', spr: 'ncav', n: 50, cols: 10, dead: { 6: [0, 1, 2] }, k: { 0: [0.85, 1.98], 2: [0.98, 0.88], 6: [0.62, 0.40, 'charge'], 7: [1.05, 1.15, 'idle', 1, .5], 8: [1.25, 2.7, 'rout', 1, 1] } },
  { id: 'rd', side: 'N', spr: 'ninf', n: 80, cols: 10, k: { 0: [1.25, 1.82], 2: [1.22, 0.46], 7: [1.3, 0.62, 'idle', 1, .25], 8: [1.9, 2.0, 'rout', 1, 1] } },
  { id: 'rdc', side: 'N', spr: 'ncav', n: 30, cols: 6, k: { 0: [1.55, 1.96], 2: [1.58, 0.68], 7: [1.62, 0.75, 'idle', 1, .2], 8: [2.1, 2.05, 'rout', 1, 1] } },
  { id: 'yl', side: 'N', spr: 'ninf', n: 70, cols: 10, k: { 0: [0.6, 2.22], 2: [1.28, -0.05], 7: [1.36, 0.06, 'idle', 1, .2], 8: [2.25, 0.9, 'rout', 1, 1] } },
  { id: 'mj', side: 'J', spr: 'jinf', n: 100, cols: 10, k: { 0: [1.05, 2.26], 2: [1.02, -0.62], 7: [1.75, -1.08], 8: [2.35, -1.55] } },
  { id: 'mjc', side: 'J', spr: 'jcav', n: 70, cols: 10, k: { 0: [1.45, 2.32], 2: [1.42, -0.8], 7: [2.2, -1.25], 8: [2.75, -1.65] } },
  { id: 'ng', side: 'N', spr: 'ngun', n: 49, special: 'guns', k: { 0: [0, 0, 'idle'], 2: [0, 0, 'idle'], 3: [0, 0, 'fire'], 5: [0, 0, 'idle'] } },
  { id: 'el', side: 'N', spr: 'ele', n: 10, special: 'ele', k: { 0: [0, 0], 8: [0.55, 1.6, 'rout', 1, 1] } }
];
const NSTEPS = 9;
for (const f of FORMS) { const ks = Object.keys(f.k).map(Number).sort((a, b) => a - b); f.st = []; let cur = null; for (let s = 0; s < NSTEPS; s++) { if (f.k[s]) { const v = f.k[s]; cur = { E: v[0], N: v[1], state: v[2] || 'idle', a: v[3] ?? 1, d: v[4] ?? 0 }; } f.st.push(cur || { E: f.k[ks[0]][0], N: f.k[ks[0]][1], state: 'idle', a: 1, d: 0 }); } }
// gun lines: camp row, then an arc round the grove
{ const g = FORMS.find(f => f.id === 'ng'); g.p0 = []; g.p1 = []; const bat = [4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 3]; let i = 0;
  bat.forEach((n, b) => { const a = (78 - b * (120 / 13)) * Math.PI / 180, R = .98, cE = 0.12 + Math.cos(a) * R * 1.08, cN = -0.04 + Math.sin(a) * R, tE = -Math.sin(a), tN = Math.cos(a); for (let j = 0; j < n; j++) { const o = (j - (n - 1) / 2) * .07; g.p1.push(K(cE + tE * o, cN + tN * o)); g.p0.push(K(-0.05 + (i % 25) * .068, 1.66 + Math.floor(i / 25) * .06)); i++; } });
  const e = FORMS.find(f => f.id === 'el'); e.p1 = [[0.48, 1.33], [0.68, 1.32], [0.86, 1.24], [1.42, 0.74], [1.2, 0.78], [1.62, 0.34], [1.52, 0.08], [1.28, -0.36], [1.15, -0.98], [0.88, -0.95]].map(p => K(...p)); e.p0 = e.p1.map((p, i) => K(0.62 + (i % 5) * .09, 1.98 + Math.floor(i / 5) * .17)); }
const FACE = { C: K(0.9, 1.1), N: GC, J: GC, F: GC };

/* ================= the story ================= */
const STEPS = [
  { when: '23 June 1757', light: 'day', cam: [0.62, 0.62, .42], title: 'The Battle of Plassey', h1: true,
    html: `<p>On 23 June 1757 Siraj ud-Daula, the Nawab of Bengal, lost a battle in a mango grove to an army about a sixteenth the size of his own. Bengal was the richest province of the Mughal empire. The next morning the East India Company's man, Mir Jafar, was saluted as its new governor.</p><p>Robert Clive had marched north from Chandernagar on 13 June with 800 Europeans, 2,200 south Indian sepoys and eight cannon. A day short of Plassey his officers voted strongly against going on. He went anyway, counting on a secret promise from the Nawab's own general, Mir Jafar.</p><p class="note">The map is a diorama: distances are compressed about 16 times and positions are schematic, drawn from William Dalrymple's <cite>The Anarchy</cite> (2019), chapter 3. Use Next, the arrow keys or a swipe on this panel. Drag the map to look around, or tap the corner map.</p>`,
    labels: [['Hunting lodge', LODGE, 'i'], ['Mango grove', K(0.12, -0.22), 'i'], ["Nawab's entrenched camp", K(0.8, 2.3), 'i'], ['Bhagirathi', K(-1.0, 1.4), 'r'], ['Village', K(0.15, -0.92), 'i'], ['Tank', TANK, 'i'], ['Entrenchment', K(1.05, 1.5), 'i'], ['Mud bank', K(0.62, -0.05), 'i']] },
  { when: '23 June, 1 a.m.', light: 'night', rain: .25, cam: [0.3, 0.95, .6], title: 'Plassey',
    html: `<p>The army crossed the river and reached Plassey at about 1 a.m. in a pre-monsoon downpour. Clive slept in the Nawab's brick hunting lodge. His soldiers sheltered under the mango trees behind it.</p><p>The country here was a waterscape of paddy, streams and fish ponds, with raised mounds standing out of it. A village of wattle huts stood on one. On another, inside a bend of the river, stood the lodge, named for a grove of orange-flowered palash trees.</p><p>A short way north, behind an entrenchment, Siraj ud-Daula's army of about 50,000 lay in its camp.</p>`,
    labels: [["Clive's army", 'ce', 'C'], ["The Nawab's camp, about 50,000", K(0.8, 2.0), 'N'], ['Hunting lodge', LODGE, 'i']] },
  { when: '23 June, morning', light: 'morning', cam: [0.65, 0.55, .5], title: 'Fifty thousand against three thousand',
    html: `<p>At first light Clive climbed onto the lodge's flat roof. The Nawab's army was coming out of its camp to surround him. He counted 35,000 infantry, 15,000 cavalry and 53 heavy guns, with a team of French experts superintending the artillery.</p><p>Elephants covered in scarlet embroidery, horsemen with drawn swords and cannon hauled by trains of oxen made, he wrote, <span class="q">"a pompous and fabulous sight."</span> With the river at his back, he had no way out by 8 a.m.</p><p class="note">Each figure stands for about 100 men. Every gun is drawn.</p>`,
    labels: [['Clive', 'ce', 'C'], ['Mir Madan', 'mmc', 'N'], ['Mir Jafar', 'mj', 'J'], ['French gunners', 'fr', 'F'], ["Siraj ud-Daula's tent", ROYAL, 'N']],
    arrows: [[[0.3, 1.9], [0.45, 1.4], [0.55, 1.12], 'N'], [[0.85, 1.95], [0.95, 1.4], [0.98, 0.98], 'N'], [[1.25, 1.8], [1.24, 1.1], [1.22, 0.56], 'N'], [[0.6, 2.2], [1.15, 1.2], [1.28, 0.05], 'N'], [[1.05, 2.25], [1.35, 0.8], [1.05, -0.5], 'J']] },
  { when: '8 a.m.', light: 'day', fire: 1, cam: [0.25, 0.22, .95], title: 'The cannonade',
    html: `<p>The Nawab's guns opened fire. After losing thirty sepoys, Clive pulled his men back behind the mud bank that bounded the grove. The guns were planted around him at a distance from one another, so rushing them was out of the question.</p><p>One officer recorded Clive's plan: hold out through the day, then at night sling muskets over shoulders and march back to Calcutta. Most of the officers doubted they would win.</p>`,
    labels: [['Behind the mud bank', 'ce', 'C'], ['53 guns, spread wide', K(0.95, 0.72), 'N'], ['Mud bank', K(-0.22, 0.27), 'i']],
    arrows: [[[0.18, 0.3], [0.18, 0.1], 'C']] },
  { when: 'Through the morning', light: 'day', fire: 1, cam: [1.12, -0.5, .85], title: 'Mir Jafar waits',
    html: `<p>On the flank, Mir Jafar's division held its ground and took no part. He had promised Clive in secret that he would not fight for the Nawab.</p><p>Clive could not be sure of him. At 7 a.m. he had written that if Mir Jafar stayed silent, he would make peace with Siraj instead.</p>`,
    labels: [['Mir Jafar, holding back', 'mj', 'J'], ['His cavalry', 'mjc', 'J']] },
  { when: 'Towards noon', light: 'storm', rain: 1, cam: [0.55, 0.5, .55], title: 'The storm',
    html: `<p>The sky darkened, thunder boomed and a monsoon storm broke over the field, turning it to mud. The Company's men kept their powder and fuses dry under tarpaulins. The Nawab's gunners did not.</p><p>Within ten minutes of the first rain, every one of Siraj's guns had fallen silent.</p>`,
    labels: [['Guns fall silent', K(0.95, 0.72), 'N'], ['Powder kept dry', 'ce', 'C']] },
  { when: 'After the rain', light: 'clearing', rain: .3, cam: [0.62, 0.5, .88], title: 'Mir Madan charges',
    html: `<p>Assuming the Company's guns must be soaked too, the Nawab's cavalry commander, Mir Madan, sent 5,000 of his elite Afghan horsemen at the Company's right. They rode into rapid, ordered fire from cannon and muskets.</p><p>The Mughal historian Ghulam Hussain Khan described <span class="q">"an incessant rain of balls and bullets."</span> A cannonball struck Mir Madan in the stomach and killed him.</p>`,
    labels: [['Mir Madan falls', K(0.62, 0.42), 'N'], ["Company's right", 'cs2', 'C']],
    arrows: [[[0.98, 0.9], [0.85, 0.6], [0.66, 0.45], 'N']] },
  { when: 'Early afternoon', light: 'day', cam: [0.6, 0.55, .62], title: 'The army comes apart',
    html: `<p>Mir Madan's artillerymen carried his body back into the tents, and soldiers began to drift after them. Mir Jafar's cavalry moved away and left the fighting, as he had promised.</p><p>Clive's deputy, Major Kilpatrick, saw batteries being abandoned and advanced to hold them without orders. Clive threatened to arrest him. The disobedience won the battle: grenadiers, sepoys and two field guns took a rise near the tank, then a post 300 yards from the camp entrance.</p>`,
    labels: [['Kilpatrick, without orders', 'cg', 'C'], ['Mir Jafar draws off', 'mj', 'J']],
    arrows: [[[0.03, 0.12], [0.06, 0.45], [0.1, 0.72], 'C'], [[1.02, -0.62], [1.4, -0.85], [1.72, -1.05], 'J'], [[0.66, 0.45], [0.85, 0.8], [1.03, 1.1], 'N']] },
  { when: 'Afternoon', light: 'dusk', cam: [0.85, 1.55, .46], title: 'Rout',
    html: `<p>The retreat became a stampede. The Company chased the Nawab's army six miles and passed more than 40 abandoned cannon.</p><p>Clive put the Nawab's dead at about 500. His own losses were 22 killed and 50 wounded. Siraj ud-Daula escaped on a camel.</p><p class="note">The five fallen figures stand for Clive's estimate of about 500 dead. Next: Siraj ud-Daula's flight.</p>`,
    labels: [['Abandoned guns', K(1.1, 0.6), 'N'], ['Siraj ud-Daula escapes on a camel', '@camel', 'N'], ['Company pursues', 'ce', 'C'], ['To Murshidabad, about 40 km', K(0.6, 2.9), 'i']],
    arrows: [[[0.6, 1.2], [0.7, 1.9], [0.8, 2.6], 'N'], [[1.3, 0.7], [1.6, 1.4], [1.9, 2.0], 'N'], [[1.36, 0.1], [1.8, 0.5], [2.2, 0.9], 'N'], [[0.2, 0.1], [0.28, 0.5], [0.36, 0.8], 'C']] }
];
const LIGHTS = { day: [0xffffff, 0], night: [0x3a4a7c, .78], morning: [0xf6dcaa, .34], storm: [0x6c7783, .66], clearing: [0x8a929b, .38], dusk: [0xeab48a, .42] };

export { KM, E0, N0, K, KI, EXT, PXM, TS, LRM, LN, kp, RIVER, LODGE, ROYAL, TANK, VILL, GC, BANK, TRENCH, DITCH, ROAD, MOUNDS, inGrove, inCamp, inField, heightAt, paintTerrain, FORMS, NSTEPS, FACE, STEPS, LIGHTS };
