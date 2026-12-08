/* The campaign runtime: loads the sheets, builds both maps and drives the steps, camera, panel and minimap. */
import * as PIXI from 'pixi.js';
import { S, C45, C30, ISO, UNISO, clamp, lerp, sstep, ease, rnd, setSeed, mr, RM, dirOf, cr } from './core';
import { K, E0, N0, EXT, PXM, TS, LODGE, ROYAL, inCamp, inField, heightAt, paintTerrain, FORMS, NSTEPS, FACE, STEPS, LIGHTS, kp } from './battle';
import { RK, BKM, FSTEPS, makeFlight } from './flight';

async function loadSheets(base, lmsg) {
  const meta = await (await fetch(`${base}/sprites.json`)).json();
  const ids = Object.keys(meta), bm = {}; let k = 0;
  await Promise.all(ids.map(async (id) => { const im = new Image(); im.src = `${base}/${meta[id].img}`; await im.decode(); bm[id] = im; k++; lmsg.textContent = `Preparing sprites ${k} of ${ids.length}`; }));
  return { meta, bm };
}

export async function start(root, { base, cls, fonts }) {
  const $ = (n) => root.querySelector(`[data-el="${n}"]`);
  const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const lmsg = $('lmsg');
  const { meta, bm } = await loadSheets(base, lmsg);
  const ALL = STEPS.concat(FSTEPS); let scene = 'battle', FL = null, userMoved = false;
  lmsg.textContent = 'Painting the battlefield…'; await new Promise(r => setTimeout(r, 30));
  const terr = paintTerrain();
  try { await Promise.race([Promise.all([`600 13px ${fonts.ui}`, `italic 16px ${fonts.display}`].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  const stageEl = $('stage'), panel = $('panel');
  const app = new PIXI.Application();
  await app.init({ resizeTo: stageEl, background: '#1b1813', antialias: true, resolution: Math.min(devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl' });
  stageEl.appendChild(app.canvas);
  $('load').style.display = 'none';
  const TEX = {};
  for (const id in meta) { const m = meta[id], src = new PIXI.ImageSource({ resource: bm[id] }), [w, h] = m.cell; TEX[id] = {}; m.order.forEach((k, i) => { TEX[id][k] = new PIXI.Texture({ source: src, frame: new PIXI.Rectangle((i % m.cols) * w, Math.floor(i / m.cols) * h, w, h) }); }); }

  /* layers */
  const world = new PIXI.Container(); app.stage.addChild(world);
  let gtex; try { gtex = new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: terr.cv, autoGenerateMipmaps: true }) }); } catch (e) { gtex = PIXI.Texture.from(terr.cv); }
  const groundC = new PIXI.Container(); groundC.setFromMatrix(new PIXI.Matrix(C45 * S / PXM, C30 * S / PXM, -C45 * S / PXM, C30 * S / PXM, 0, -2 * EXT * C30 * S));
  groundC.addChild(new PIXI.Sprite(gtex)); world.addChild(groundC);
  const trailB = new PIXI.Graphics(); groundC.addChild(trailB);
  const arrowsG = new PIXI.Graphics(); groundC.addChild(arrowsG);
  const glintTex = PIXI.Texture.from((() => { const c = document.createElement('canvas'); c.width = 48; c.height = 10; const g = c.getContext('2d'); const r = g.createRadialGradient(24, 5, 0, 24, 5, 24); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.save(); g.scale(1, .2); g.beginPath(); g.arc(24, 25, 24, 0, 7); g.fill(); g.restore(); return c; })());
  const glints = []; for (let i = 0; i < 160 && terr.water.length; i++) { const s = new PIXI.Sprite(glintTex); s.anchor.set(.5); s.blendMode = 'add'; groundC.addChild(s); const gl = { s, t: mr() * 4, life: 2 + mr() * 2.5 }; gl.respawn = () => { const p = terr.water[Math.floor(mr() * terr.water.length)]; gl.x = p[0]; gl.z = p[1]; gl.sc = .5 + mr() * .9; }; gl.respawn(); glints.push(gl); }
  const shadowLayer = new PIXI.Container(); world.addChild(shadowLayer); if (PIXI.AlphaFilter) shadowLayer.filters = [new PIXI.AlphaFilter({ alpha: .38 })]; else shadowLayer.alpha = .38;
  const units = new PIXI.Container(); units.sortableChildren = true; world.addChild(units);
  const ghostL = new PIXI.Container(); world.addChild(ghostL);
  const fx = new PIXI.Container(); world.addChild(fx);
  const glowL = new PIXI.Container(); world.addChild(glowL);
  const tint = new PIXI.Sprite(PIXI.Texture.WHITE); tint.blendMode = 'multiply'; app.stage.addChild(tint);
  const rainG = new PIXI.Graphics(); app.stage.addChild(rainG);
  const flashS = new PIXI.Sprite(PIXI.Texture.WHITE); flashS.alpha = 0; app.stage.addChild(flashS);
  const fadeS = new PIXI.Sprite(PIXI.Texture.WHITE); fadeS.tint = 0x0d0b08; fadeS.alpha = 0; app.stage.addChild(fadeS);
  const fadeTxt = new PIXI.Text({ text: 'Painting the river country…', style: { fontFamily: fonts.display, fontStyle: 'italic', fontSize: 20, fill: '#f4ecdc', stroke: { color: '#120e08', width: 5, join: 'round' } } }); fadeTxt.anchor.set(.5); fadeTxt.alpha = 0; app.stage.addChild(fadeTxt);
  const darkS = new PIXI.Sprite(PIXI.Texture.WHITE); darkS.tint = 0x0d0b08; darkS.alpha = 0;
  const fade = { v: 0, to: 0, pend: null, painted: false }; let zoomTx = null, bridge = 0, BK = 1, BO = [0, 0];
  const labelL = new PIXI.Container(); app.stage.addChild(labelL);
  const puff = (r, g, b) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(.5, `rgba(${r},${g},${b},.5)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return PIXI.Texture.from(c); };
  const smokeTex = puff(246, 242, 234), dirtTex = puff(122, 96, 60);
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const r = x.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,214,140,1)'); r.addColorStop(.35, 'rgba(255,150,60,.55)'); r.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return PIXI.Texture.from(c); })();

  /* sprites */
  const U = []; const GHOST = { C: 0xff8a70, N: 0xffd27a, J: 0xe8dcbc, F: 0x9ab8ff };
  function sprite(type, x, z, o = {}) { const m = meta[type]; if (!m) return null; const sp = new PIXI.Sprite(), sh = new PIXI.Sprite(); sp.anchor.set(m.anchor[0] / m.cell[0], m.anchor[1] / m.cell[1]); sh.anchor.copyFrom(sp.anchor); sp.scale.set(.5); sh.scale.set(.5); units.addChild(sp); shadowLayer.addChild(sh); const u = Object.assign({ type, m, F: TEX[type], x, z, dir: 0, anim: 'idle', t: mr() * 5, fps: 10, sp, sh, alpha: 1 }, o); U.push(u); return u; }
  function draw(u) {
    const n = u.m.anims[u.anim] || 1, d = u.m.dirs === 1 ? 0 : u.dir;
    const f = u.anim === 'die' || u.anim === 'fire' ? Math.max(0, Math.min(n - 1, Math.floor(u.t * u.fps))) : Math.floor(u.t * u.fps) % n;
    u.frame = f; u.sp.texture = u.F[`${u.anim}:${d}:${f}`] || u.F[`idle:${d}:0`];
    u.sh.texture = u.F[`S:${u.anim}:${d}:${u.anim === 'die' ? n - 1 : 0}`] || u.F[`S:idle:${d}:0`];
    const p = ISO(u.x, u.z, heightAt(u.x, u.z)); u.sp.position.set(p[0], p[1]); u.sh.position.set(p[0], p[1]); u.px = p[0]; u.py = p[1];
    u.sp.zIndex = p[1] + (u.anim === 'die' && f === n - 1 ? -6 : 0);
    const fog = 1 - sstep(EXT - 10, EXT + 4, Math.max(Math.abs(u.x), Math.abs(u.z))); u.sp.alpha = u.alpha * fog * (u.see ?? 1); u.sh.alpha = u.alpha * fog;
    if (u.f) { if (u.occ && u.alpha > .3) { if (!u.gh) { u.gh = new PIXI.Sprite(); u.gh.anchor.copyFrom(u.sp.anchor); u.gh.scale.set(.5); u.gh.tint = GHOST[u.f.side]; ghostL.addChild(u.gh); } u.gh.visible = true; u.gh.texture = u.sp.texture; u.gh.position.set(p[0], p[1]); u.gh.alpha = .62 * u.alpha * fog; } else if (u.gh) u.gh.visible = false; }
  }

  /* scenery */
  setSeed(3); const mango = ['mango1', 'mango2', 'mango3', 'mango4'];
  for (let E = -0.24; E <= 0.5; E += .052) for (let N = -0.19; N <= 0.0; N += .052) { const p = K(E + (rnd() - .5) * .022, N + (rnd() - .5) * .022); sprite(mango[Math.floor(rnd() * 4)], ...p); }
  sprite('lodge', ...LODGE);
  for (const [E, N] of [[-0.6, 0.5], [-0.56, 0.24], [-0.38, 0.5], [-0.66, 0.36], [-0.36, 0.22], [-0.5, 0.56]]) sprite('palash', ...K(E, N));
  [[0.05, -0.66], [0.2, -0.62], [0.28, -0.76], [0.1, -0.82], [0.0, -0.76], [0.22, -0.86]].forEach(([E, N], i) => sprite(i % 2 ? 'hut2' : 'hut1', ...K(E, N)));
  for (const [E, N] of [[0.14, -0.71], [0.32, -0.66]]) sprite('hay', ...K(E, N));
  for (const [E, N] of [[-0.04, -0.6], [0.38, -0.8]]) sprite('banyan', ...K(E, N));
  for (const [E, N] of [[0.33, -0.58], [-0.06, -0.86]]) sprite('bamboo', ...K(E, N));
  for (const [E, N] of [[0.26, -0.54], [0.06, -0.94], [-0.75, -0.2], [-0.8, 0.85], [-0.62, 1.15], [-0.7, -0.6], [-0.25, 1.6]]) sprite(Math.round((E + N) * 10) % 2 ? 'palm1' : 'palm2', ...K(E, N));
  setSeed(17); for (let i = 0; i < 70; i++) { const E = -0.1 + rnd() * 1.75, N = 1.62 + rnd() * .72; const p = K(E, N); if (Math.hypot(p[0] - ROYAL[0], p[1] - ROYAL[1]) < 6) continue; sprite('tent', ...p); }
  sprite('royal', ...ROYAL);
  const CAMELP = cr(kp([[0.8, 2.12], [0.86, 2.4], [0.98, 2.72], [1.1, 3.0], [1.18, 3.35]]), 10), CAMELL = (() => { let L = 0; for (let i = 1; i < CAMELP.length; i++) L += Math.hypot(CAMELP[i][0] - CAMELP[i - 1][0], CAMELP[i][1] - CAMELP[i - 1][1]); return L; })();
  const camelU = sprite('camel', ...CAMELP[0], { fps: 9 }); camelU.alpha = 0; let camelT = -1; const camelTrail = [];
  setSeed(29); for (let i = 0; i < 260; i++) { const x = -EXT + 6 + rnd() * (EXT * 2 - 12), z = -EXT + 6 + rnd() * (EXT * 2 - 12); if (terr.isFarm(x, z) || terr.fld('sand', x, z) > .2 || terr.fld('dirt', x, z) > .3 || terr.fld('grove', x, z) > .2 || terr.fld('trample', x, z) > .3 || inCamp(x, z, .1) || inField(x, z)) continue; const r = rnd(); sprite(r < .4 ? (rnd() < .5 ? 'bush1' : 'bush2') : r < .55 ? 'rock1' : r < .8 ? mango[i % 4] : r < .9 ? 'banyan' : (rnd() < .5 ? 'palm1' : 'palm2'), x, z); }
  for (const [x0, z0, w] of terr.plots) if (rnd() < .3) sprite(rnd() < .5 ? 'bush1' : 'bush2', x0 - .5 + (rnd() < .5 ? 0 : w + 1), z0 + rnd() * w);

  /* armies */
  setSeed(777);
  for (const f of FORMS) {
    f.figs = []; const kind = f.spr === 'ncav' || f.spr === 'jcav' ? 'cav' : f.spr.endsWith('gun') ? 'gun' : f.spr === 'ele' ? 'ele' : 'inf';
    f.kind = kind; f.sp = kind === 'cav' ? 1.6 : kind === 'gun' ? 3.0 : .95; f.speed = kind === 'cav' ? 7 : kind === 'ele' ? 3 : kind === 'gun' ? 3 : 3.6;
    const rows = Math.ceil(f.n / (f.cols || 1));
    for (let i = 0; i < f.n; i++) { const a = rnd() * 6.283, m = .3 + rnd() * .7; const fig = sprite(f.spr, 0, 0, { f, i, c: i % (f.cols || 1), r: Math.floor(i / (f.cols || 1)), rows, sc: [Math.cos(a) * m, Math.sin(a) * m], jit: [(rnd() - .5) * .3, (rnd() - .5) * .3], timer: mr() * 4, fps: kind === 'cav' ? 12 : kind === 'ele' ? 6 : 10 }); f.figs.push(fig); }
    f.deadAt = []; if (f.dead) for (const s in f.dead) for (const i of f.dead[s]) f.deadAt[i] = +s;
  }
  function slot(f, fig, s) {
    const st = f.st[s];
    if (f.special) { const b = s === 0 || s === 1 ? f.p0[fig.i] : f.p1[fig.i]; const o = st.state === 'rout' ? K(st.E, st.N) : [0, 0], off = st.state === 'rout' ? [o[0] - K(0, 0)[0], o[1] - K(0, 0)[1]] : [0, 0]; return [b[0] + off[0] + fig.sc[0] * st.d * 10, b[1] + off[1] + fig.sc[1] * st.d * 10]; }
    const c = K(st.E, st.N), t = FACE[f.side]; let fx = t[0] - c[0], fz = t[1] - c[1]; if (st.state === 'rout') { const pr = K(f.st[s - 1].E, f.st[s - 1].N); fx = c[0] - pr[0]; fz = c[1] - pr[1]; } const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; const rx = fz, rz = -fx;
    const u = (fig.c - ((f.cols || 1) - 1) / 2) * f.sp + fig.jit[0], v = -(fig.r - (fig.rows - 1) / 2) * f.sp * .9 + fig.jit[1];
    return [c[0] + rx * u + fx * v + fig.sc[0] * st.d * 9, c[1] + rz * u + fz * v + fig.sc[1] * st.d * 9];
  }
  function faceDir(f, x, z) { const t = FACE[f.side]; return dirOf(t[0] - x, t[1] - z); }

  /* step machine */
  let step = -1;
  const sceneOf = s => ALL[s].scene || 'battle';
  function switchScene(want) {
    if (want === 'flight' && !FL) { FL = makeFlight({ TEX, meta, glowTex, smokeTex, COL, MCOL }); app.stage.addChildAt(FL.world, app.stage.getChildIndex(world)); app.stage.addChildAt(darkS, app.stage.getChildIndex(world)); }
    if (want === 'battle') { bridge = 0; world.alpha = 1; darkS.alpha = 0; if (FL) FL.allA = FL.fieldA = 1; }
    scene = want; world.visible = want === 'battle'; if (FL) FL.world.visible = want === 'flight';
    keyEl.innerHTML = want === 'flight' ? '<span><i style="background:#e0a020"></i>Siraj ud-Daula</span><span><i style="background:#c9b98e"></i>Mir Jafar\'s men</span><span><i style="background:#c8321e"></i>Company</span>' : KEY0;
    noteEl.textContent = want === 'flight' ? 'Regional map: about 2 m of diorama for each km. Dark ground is still unexplored.' : NOTE0;
    for (const l of labs) l.c.destroy({ children: true }); labs = []; arrowsG.clear();
  }
  function goStep(s, instant) {
    s = clamp(s, 0, ALL.length - 1);
    if (sceneOf(s) !== scene) {
      if (instant || RM) switchScene(sceneOf(s));
      else if (scene === 'battle' && sceneOf(s) === 'flight') { step = s; renderPanel(); for (const l of labs) l.c.destroy({ children: true }); labs = []; zoomTx = { s, phase: 0 }; try { history.replaceState(history.state, '', '#step-' + s); } catch (e) {} return; }
      else { step = s; renderPanel(); for (const l of labs) l.c.destroy({ children: true }); labs = []; fade.to = 1; fade.pend = s; try { history.replaceState(history.state, '', '#step-' + s); } catch (e) {} return; }
    }
    applyStep(s, instant);
  }
  function applyStep(s, instant) {
    const prev = step; step = s; userMoved = false;
    if (scene === 'battle') for (const f of FORMS) {
      const st = f.st[s]; let T = 0; const tg = f.figs.map(fig => slot(f, fig, f.deadAt[fig.i] !== undefined && s >= f.deadAt[fig.i] ? f.deadAt[fig.i] : s));
      f.figs.forEach((fig, i) => { T = Math.max(T, Math.hypot(tg[i][0] - fig.x, tg[i][1] - fig.z)); });
      const speed = f.speed * (st.state === 'rout' ? 1.6 : st.state === 'charge' ? 1.5 : 1); T = instant ? 0 : clamp(T / speed, .01, 7);
      f.figs.forEach((fig, i) => { fig.from = [fig.x, fig.z]; fig.to = tg[i]; fig.T = T * (0.85 + mr() * .15); fig.mt = 0; fig.dead = f.deadAt[fig.i] !== undefined && s >= f.deadAt[fig.i]; if (!fig.dead && fig.anim === 'die') { fig.anim = 'idle'; } if (fig.dead && instant) { fig.anim = 'die'; fig.t = 99; } fig.alphaTo = st.state === 'rout' ? 0 : st.a; if (instant) { fig.x = tg[i][0]; fig.z = tg[i][1]; fig.alpha = fig.alphaTo; } });
      f.state = st.state;
    }
    else FL.enter(s - NSTEPS);
    if (scene === 'battle') { camelT = s === 8 ? 0 : -1; camelU.alpha = 0; camelTrail.length = 0; trailB.clear(); }
    const S0 = ALL[s]; light.to = LIGHTS[S0.light] || LIGHTS.day; light.t = 0; light.from = [...light.cur];
    if (S0.light === 'storm' && prev !== s && !instant && !RM) flash.v = 1;
    rainTo = S0.rain || 0;
    camGo(S0.cam, instant);
    renderPanel(); buildLabels(); arrowT = 0;
    try { history.replaceState(history.state, '', '#step-' + s); } catch (e) {}
  }

  /* lighting */
  const light = { cur: [0xffffff, 0], from: [0xffffff, 0], to: [0xffffff, 0], t: 1 };
  const mixC = (a, b, t) => { const ar = a >> 16, ag = a >> 8 & 255, ab = a & 255, br = b >> 16, bg = b >> 8 & 255, bb = b & 255; return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t)); };
  let rainTo = 0, rain = 0; const flash = { v: 0 };
  const drops = Array.from({ length: 260 }, () => [mr(), mr(), .7 + mr() * .6]);
  const fires = []; setSeed(55); for (let i = 0; i < 30; i++) fires.push(K(-0.05 + rnd() * 1.65, 1.62 + rnd() * .7)); for (const p of [[0.0, -0.1], [0.3, -0.05], [-0.2, 0.0], [-0.47, 0.3]]) fires.push(K(...p));
  const fireS = fires.map(p => { const s = new PIXI.Sprite(glowTex); s.anchor.set(.5); s.blendMode = 'add'; s.alpha = 0; const q = ISO(p[0], p[1], heightAt(p[0], p[1])); s.position.set(q[0], q[1]); glowL.addChild(s); return s; });

  /* camera */
  const cam = { x: 0, y: 0, z: .5, from: null, to: null, t: 1 };
  function viewport() { const W = app.screen.width, H = app.screen.height, phone = W < 700; const pr = panel.getBoundingClientRect(); return phone ? { fx: W / 2, fy: Math.max(90, (H - pr.height) / 2 + 10), k: clamp(W / 1100, .5, 1) } : { fx: (pr.right + 10 + W) / 2, fy: H / 2, k: clamp(Math.min(W - pr.right, H * 1.6) / 1000, .55, 1.1) }; }
  function camGo(c, instant) { cam.dur = 1.8; const p = ISO(...(scene === 'flight' ? RK : K)(c[0], c[1])), v = viewport(); const to = { x: p[0], y: p[1], z: c[2] * v.k }; if (instant || RM) { cam.x = to.x; cam.y = to.y; cam.z = to.z; cam.t = 1; } else { cam.from = { x: cam.x, y: cam.y, z: cam.z }; cam.to = to; cam.t = 0; } }
  function place() { const v = viewport(), px = v.fx - cam.x * cam.z, py = v.fy - cam.y * cam.z; if (FL) { FL.world.scale.set(cam.z); FL.world.position.set(px, py); } if (bridge) { world.scale.set(cam.z * BK); world.position.set(px + BO[0] * cam.z, py + BO[1] * cam.z); darkS.width = app.screen.width; darkS.height = app.screen.height; } else { world.scale.set(cam.z); world.position.set(px, py); } }
  const ptr = new Map(); let pinch0 = 0, zoom0 = 1;
  stageEl.addEventListener('pointerdown', e => { stageEl.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); cam.t = 1; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = cam.z; } });
  stageEl.addEventListener('pointermove', e => { if (!ptr.has(e.pointerId)) return; const pv = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) { if (Math.abs(e.clientX - pv[0]) + Math.abs(e.clientY - pv[1]) > 2) userMoved = true; cam.x -= (e.clientX - pv[0]) / cam.z; cam.y -= (e.clientY - pv[1]) / cam.z; } else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; cam.z = clamp(zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0, .25, 2.2); } });
  const up = e => ptr.delete(e.pointerId); stageEl.addEventListener('pointerup', up); stageEl.addEventListener('pointercancel', up);
  stageEl.addEventListener('wheel', e => { e.preventDefault(); cam.t = 1; userMoved = true; cam.z = clamp(cam.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), .25, 2.2); }, { passive: false });

  /* labels and arrows */
  let labs = [], arrowT = 0;
  const COL = { C: 0xc8321e, N: 0xe0a020, J: 0xb9a97e, F: 0x3d62b0, i: 0xf1e8d4, r: 0x9fd0ec };
  function buildLabels() {
    for (const l of labs) l.c.destroy({ children: true }); labs = [];
    for (const [text, at, kind] of ALL[step].labels || []) {
      const c = new PIXI.Container(); c.alpha = 0;
      const place = kind === 'i' || kind === 'r';
      const t = new PIXI.Text({ text, style: place ? { fontFamily: fonts.display, fontStyle: 'italic', fontSize: 17, fill: kind === 'r' ? '#cfe8f6' : '#fbf3e0', stroke: { color: '#1a140c', width: 4, join: 'round' } } : { fontFamily: fonts.ui, fontWeight: '600', fontSize: 13, fill: '#f6eedc' } });
      t.resolution = Math.min(devicePixelRatio || 1, 2);
      if (!place) { const pad = 7, bg = new PIXI.Graphics(); bg.roundRect(-pad - 4, -pad + 1, t.width + pad * 2 + 4, t.height + pad * 2 - 2, 5).fill({ color: 0x18140e, alpha: .86 }); bg.rect(-pad - 4, -pad + 1, 4, t.height + pad * 2 - 2).fill({ color: COL[kind] }); c.addChild(bg); const ln = new PIXI.Graphics(); c.addChild(ln); c.ln = ln; }
      c.addChild(t); t.position.set(0, 0); c.tw = t.width; c.th = t.height; labelL.addChild(c);
      labs.push({ c, at, kind, place });
    }
  }
  function anchorOf(at) { if (at === '@camel') return camelU.alpha > .3 ? [camelU.x, camelU.z, 3.2] : null; if (typeof at === 'string') { const f = FORMS.find(q => q.id === at); let x = 0, z = 0, n = 0; for (const fig of f.figs) if (!fig.dead) { x += fig.x; z += fig.z; n++; } return n ? [x / n, z / n, 2.2] : null; } return [at[0], at[1], 0]; }
  function drawArrows(dt) {
    arrowT = Math.min(1, arrowT + dt / 1.6); if (scene === 'flight') { FL.drawArrows(ease(arrowT)); return; } arrowsG.clear(); const list = ALL[step].arrows; if (!list) return; const k = ease(arrowT);
    for (const a of list) {
      const side = a[a.length - 1], pts = cr(a.slice(0, -1).map(p => K(...p)), 10).map(p => [(p[0] + EXT) * PXM, (p[1] + EXT) * PXM]);
      let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
      let lim = L * k, acc = 0; const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { if (acc + seg[i - 1] >= lim) { const t = (lim - acc) / seg[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)]); break; } out.push(pts[i]); acc += seg[i - 1]; }
      if (out.length < 2) continue; const col = COL[side];
      arrowsG.moveTo(out[0][0], out[0][1]); for (let i = 1; i < out.length; i++) arrowsG.lineTo(out[i][0], out[i][1]); arrowsG.stroke({ width: 34, color: 0x120e08, alpha: .32, cap: 'round', join: 'round' });
      arrowsG.moveTo(out[0][0], out[0][1]); for (let i = 1; i < out.length; i++) arrowsG.lineTo(out[i][0], out[i][1]); arrowsG.stroke({ width: 22, color: col, alpha: .78, cap: 'round', join: 'round' });
      const e = out[out.length - 1], b = out[out.length - 2], dx = e[0] - b[0], dz = e[1] - b[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, hs = 58;
      arrowsG.poly([e[0] + ux * hs * .6, e[1] + uz * hs * .6, e[0] - ux * hs * .5 - uz * hs * .55, e[1] - uz * hs * .5 + ux * hs * .55, e[0] - ux * hs * .5 + uz * hs * .55, e[1] - uz * hs * .5 - ux * hs * .55]).fill({ color: col, alpha: .9 });
    }
  }

  /* smoke, impacts */
  const parts = [];
  function puffAt(x, z, h, big, dirt) { if (RM) return; const p = ISO(x, z, h); for (let i = 0; i < (big ? 6 : 2); i++) { const s = new PIXI.Sprite(dirt ? dirtTex : smokeTex); s.anchor.set(.5); s.position.set(p[0] + (mr() - .5) * (big ? 14 : 5), p[1] + (mr() - .5) * 4); s.alpha = 0; fx.addChild(s); parts.push({ s, age: 0, life: dirt ? 1.4 + mr() * .6 : (big ? 4.5 : 2.6) + mr() * 1.5, vx: dirt ? (mr() - .5) * 10 : 7 + mr() * 7, vy: dirt ? -22 - mr() * 14 : -5 - mr() * 6, s0: dirt ? .25 : big ? .45 : .18, g: dirt ? .5 : big ? .9 : .45, a: dirt ? .85 : big ? .8 : .62, grav: dirt ? 30 : 0 }); } }
  const muzzle = (u, reach, h) => { const a = (45 + u.dir * 45) * Math.PI / 180; return [u.x + Math.sin(a) * reach, u.z + Math.cos(a) * reach, h + heightAt(u.x, u.z)]; };
  const pending = [];

  /* panel */
  const body = $('body'), whenEl = $('when'), countEl = $('count'), dots = $('dots'), prevB = $('prev-b'), nextB = $('next-b');
  ALL.forEach((s, i) => { if (i === NSTEPS) { const gp = document.createElement('span'); gp.className = cls.gap; dots.appendChild(gp); } const b = document.createElement('button'); b.setAttribute('aria-label', 'Step ' + (i + 1) + ': ' + s.title); b.onclick = () => goStep(i); dots.appendChild(b); });
  const dotBs = [...dots.querySelectorAll('button')];
  const togB = $('mini-t');
  const setMin = m => { panel.classList.toggle(cls.min, m); togB.setAttribute('aria-expanded', String(!m)); togB.setAttribute('aria-label', m ? 'Expand the text' : 'Collapse the text'); try { localStorage.setItem('plassey-min', m ? '1' : '0'); } catch (e) {} };
  try { if (localStorage.getItem('plassey-min') === '1') setMin(true); } catch (e) {}
  togB.onclick = () => setMin(!panel.classList.contains(cls.min));
  function renderPanel() { const s = ALL[step], fl = step >= NSTEPS; whenEl.textContent = s.when; countEl.textContent = (fl ? 'The flight · ' + (step - NSTEPS + 1) + ' of ' + FSTEPS.length : 'The battle · ' + (step + 1) + ' of ' + NSTEPS); body.innerHTML = '<h2>' + s.title + '</h2>' + s.html; body.scrollTop = 0; dotBs.forEach((b, i) => { if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); prevB.disabled = step === 0; nextB.textContent = step === ALL.length - 1 ? 'Start again' : 'Next'; }
  prevB.onclick = () => goStep(step - 1); nextB.onclick = () => goStep(step === ALL.length - 1 ? 0 : step + 1);
  on(window, 'keydown', e => { if (e.key === 'ArrowRight') goStep(step + 1); else if (e.key === 'ArrowLeft') goStep(step - 1); });
  { let sx = null, sy = 0; panel.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; }); panel.addEventListener('pointerup', e => { if (sx === null) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goStep(step + (dx < 0 ? 1 : -1)); sx = null; }); }

  /* minimap */
  const mc = $('mc'), mx = mc.getContext('2d'), MW = mc.width, MH = mc.height;
  const mbase = document.createElement('canvas'); mbase.width = MW; mbase.height = MH; { const g = mbase.getContext('2d'); g.setTransform(MW / (2 * TS), MH / (2 * TS), -MW / (2 * TS), MH / (2 * TS), MW / 2, 0); g.drawImage(terr.cv, 0, 0); }
  const toMini = (x, z) => { const u = (x + EXT) / (2 * EXT), v = (z + EXT) / (2 * EXT); return [(u - v) * MW / 2 + MW / 2, (u + v) * MH / 2]; };
  const fromMini = (px, py) => { const a = (px - MW / 2) / (MW / 2), b = py / (MH / 2); const u = (a + b) / 2, v = (b - a) / 2; return [u * 2 * EXT - EXT, v * 2 * EXT - EXT]; };
  const MCOL = { C: '#e0402a', N: '#f0b030', J: '#c9b98e', F: '#4f78d0' };
  const keyEl = $('mkey'), noteEl = $('mnote'), KEY0 = keyEl.innerHTML, NOTE0 = noteEl.textContent;
  function drawMini() {
    const tm = scene === 'flight' ? (x, z) => FL.toMini(x, z, MW, MH) : toMini;
    if (scene === 'flight') FL.drawMini(mx, MW, MH); else { mx.clearRect(0, 0, MW, MH); mx.drawImage(mbase, 0, 0);
    for (const f of FORMS) { mx.fillStyle = MCOL[f.side]; for (const fig of f.figs) { if (fig.alpha < .2) continue; const p = toMini(fig.x, fig.z); mx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3); } } }
    const W = app.screen.width, H = app.screen.height; const corners = [[0, 0], [W, 0], [W, H], [0, H]].map(([sx, sy]) => { const lx = (sx - world.position.x) / cam.z, ly = (sy - world.position.y) / cam.z; return tm(...UNISO(lx, ly)); });
    mx.strokeStyle = '#fff6dc'; mx.lineWidth = 2; mx.beginPath(); corners.forEach((p, i) => i ? mx.lineTo(...p) : mx.moveTo(...p)); mx.closePath(); mx.stroke();
  }
  mc.addEventListener('pointerdown', e => { const r = mc.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * MW, py = (e.clientY - r.top) / r.height * MH; const [x, z] = scene === 'flight' ? FL.fromMini(px, py, MW, MH) : fromMini(px, py); const p = ISO(x, z); userMoved = true; cam.from = { x: cam.x, y: cam.y, z: cam.z }; cam.to = { x: p[0], y: p[1], z: cam.z }; cam.t = 0; });


  /* start */
  const h0 = parseInt((location.hash.match(/step-(\d+)/) || [])[1] || '0', 10);
  for (const f of FORMS) for (const fig of f.figs) { const p = slot(f, fig, 0); fig.x = p[0]; fig.z = p[1]; }
  goStep(clamp(h0, 0, ALL.length - 1), true);
  on(window, 'hashchange', () => { const n = parseInt((location.hash.match(/step-(\d+)/) || [])[1] || '-1', 10); if (n >= 0 && n !== step) goStep(n); });
  app.renderer.on('resize', () => place());
  let miniT = 0, clock = 0, seeT = 0;
  // trees that stand in front of soldiers turn translucent, as in AoE
  const TREEK = /^(mango|banyan|palm|palash|bamboo)/, trees = U.filter(u => TREEK.test(u.type));
  trees.forEach(t => { const m = t.m; t.hw = m.cell[0] * .5 * .3; t.top = m.anchor[1] * .5 * .92; t.see = 1; t.seeTo = 1; draw(t); });
  function seeThrough() {
    const B = new Map();
    for (const f of FORMS) for (const fig of f.figs) { if (fig.alpha < .3 || fig.px === undefined) continue; const k = Math.floor(fig.px / 40); if (!B.has(k)) B.set(k, []); B.get(k).push(fig); }
    for (const f of FORMS) for (const fig of f.figs) fig.occ = false;
    for (const t of trees) { let hit = false; for (let k = Math.floor((t.px - t.hw) / 40); k <= Math.floor((t.px + t.hw) / 40); k++) { const L = B.get(k); if (!L) continue; for (const g of L) if (Math.abs(g.px - t.px) < t.hw && g.py < t.py - 4 && g.py > t.py - t.top) { hit = true; g.occ = true; } } t.seeTo = hit ? .45 : 1; }
  }

  app.ticker.add(tk => {
    const dt = Math.min(.1, tk.deltaMS / 1000); clock += dt;
    // camera
    if (cam.t < 1 && cam.to) { cam.t = Math.min(1, cam.t + dt / (cam.dur || 1.8)); const k = ease(cam.t); cam.x = lerp(cam.from.x, cam.to.x, k); cam.y = lerp(cam.from.y, cam.to.y, k); cam.z = Math.exp(lerp(Math.log(cam.from.z), Math.log(cam.to.z), k)); }
    // chapter change: fade to black, paint the new map if needed, fade back
    if (fade.v !== fade.to) fade.v = fade.to > fade.v ? Math.min(1, fade.v + dt / .35) : Math.max(0, fade.v - dt / .6);
    if (fade.pend !== null && fade.v >= 1) {
      if (!fade.painted) { fade.painted = true; fadeTxt.alpha = sceneOf(fade.pend) === 'flight' && !FL ? 1 : 0; }
      else { const s = fade.pend; fade.pend = null; fade.painted = false; switchScene(sceneOf(s)); applyStep(s, true); fade.to = 0; fadeTxt.alpha = 0; }
    }
    if (zoomTx) {
      if (zoomTx.phase === 0) { zoomTx.b = { x: world.position.x, y: world.position.y, z: cam.z }; zoomTx.phase = 1; if (!FL) { fadeTxt.alpha = 1; } }
      else if (zoomTx.phase === 1) { zoomTx.phase = 2; }   // let the "painting" note show for a frame
      else {
        const s = zoomTx.s, b = zoomTx.b; zoomTx = null; const bc = camelT; switchScene('flight'); fadeTxt.alpha = 0;
        // the live battle diorama is nested in the regional map: battle ISO px * BK + BO = regional ISO px
        BK = 2 / 45; const o = ISO(...RK(...BKM(E0, N0))); BO = [o[0], o[1]];
        const v = viewport(), z = b.z / BK; cam.z = z; cam.x = (v.fx - b.x) / z + BO[0]; cam.y = (v.fy - b.y) / z + BO[1]; cam.t = 1;
        bridge = 1e-6; world.visible = true; camelT = bc; place();
        FL.allA = FL.fieldA = 0; applyStep(s, false); cam.dur = 3.2;
      }
    }
    if (bridge) { bridge = Math.min(1, bridge + dt / 3.2); const t = ease(bridge); world.alpha = 1 - sstep(.55, .9, t); darkS.alpha = 1 - sstep(.4, .8, t); FL.allA = sstep(.5, .85, t); FL.fieldA = sstep(.8, 1, t);
      if (bridge >= 1) { bridge = 0; world.visible = false; world.alpha = 1; darkS.alpha = 0; FL.allA = FL.fieldA = 1; } }
    if (scene === 'flight' && !userMoved && cam.t >= 1 && fade.pend === null && ALL[step].follow) { const f = FL.follow(ALL[step].follow); if (f) { const p = ISO(f[0], f[1]); const k = Math.min(1, dt * 1.6); cam.x = lerp(cam.x, p[0], k); cam.y = lerp(cam.y, p[1], k); } }
    place();
    if (scene === 'battle' || bridge) {
    // armies
    const nFire = step === 3 || step === 4, chargeStep = step === 6;
    for (const f of FORMS) {
      for (const fig of f.figs) {
        fig.t += dt;
        if (fig.mt < fig.T) {
          fig.mt += dt; const k = clamp(fig.mt / fig.T, 0, 1), kk = k < .15 ? k * k / .3 : k;
          const nx = lerp(fig.from[0], fig.to[0], k), nz = lerp(fig.from[1], fig.to[1], k);
          const vx = fig.to[0] - fig.from[0], vz = fig.to[1] - fig.from[1];
          if (Math.hypot(vx, vz) > .4 && f.kind !== 'gun') { fig.dir = dirOf(vx, vz); const mv = f.kind === 'cav' ? 'gallop' : 'walk'; if (fig.anim !== mv && fig.m.anims[mv]) { fig.anim = mv; fig.t = mr(); } }
          fig.x = nx; fig.z = nz; void kk;
        } else {
          if (fig.dead) { if (fig.anim !== 'die') { fig.anim = 'die'; fig.t = 0; fig.fps = 9; } }
          else {
            if (fig.anim === 'walk' || fig.anim === 'gallop') { fig.anim = 'idle'; fig.t = 0; }
            if (f.state !== 'rout') fig.dir = f.kind === 'gun' || f.state !== 'rout' ? faceDir(f, fig.x, fig.z) : fig.dir;
            const firing = f.state === 'fire' && (f.side !== 'N' && f.side !== 'F' ? true : nFire);
            if (firing && fig.m.anims.fire) {
              fig.timer -= dt * (chargeStep ? 2.2 : 1);
              if (fig.timer <= 0 && fig.anim === 'idle') { fig.anim = 'fire'; fig.t = 0; fig.fired = false; fig.timer = (f.kind === 'gun' ? 4 : 3) + mr() * 4; }
            }
            if (fig.anim === 'fire') {
              const shot = f.kind === 'gun' ? 1 : 2;
              if (!fig.fired && fig.t * fig.fps >= shot) { fig.fired = true; const big = f.kind === 'gun'; const m = big ? muzzle(fig, f.spr === 'ngun' ? 2.8 : 2.2, 1) : muzzle(fig, 1.25, 1.45); puffAt(...m, big, false); if (big && (f.side === 'N' || f.side === 'F')) { const tg = K(0.15 + (mr() - .5) * .6, 0.16 + (mr() - .4) * .3); pending.push({ t: .7 + mr() * .4, x: tg[0], z: tg[1] }); } }
              if (fig.t * fig.fps >= fig.m.anims.fire) { fig.anim = 'idle'; fig.t = 0; }
            }
          }
        }
        fig.alpha = lerp(fig.alpha, fig.mt < fig.T ? (f.state === 'rout' ? 1 - clamp(fig.mt / fig.T - .6, 0, .4) * 2.5 : fig.alphaTo) : fig.alphaTo, Math.min(1, dt * 3));
        if (fig.dead) fig.alpha = 1;
      }
    }
    seeT -= dt; if (seeT <= 0) { seeT = .2; seeThrough(); }
    if (camelT >= 0) { // Siraj rides out of the camp and off the north edge
      camelT += dt; const d = Math.max(0, camelT - 1.6) * 5; camelU.t += dt;
      if (d < CAMELL) { let acc = 0, i = 1; for (; i < CAMELP.length; i++) { const sl = Math.hypot(CAMELP[i][0] - CAMELP[i - 1][0], CAMELP[i][1] - CAMELP[i - 1][1]); if (acc + sl >= d) break; acc += sl; } i = Math.min(i, CAMELP.length - 1); const a = CAMELP[i - 1], b = CAMELP[i], sl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = (d - acc) / sl;
        camelU.x = lerp(a[0], b[0], t); camelU.z = lerp(a[1], b[1], t); camelU.dir = dirOf(b[0] - a[0], b[1] - a[1]); camelU.anim = d > 0 ? 'walk' : 'idle'; camelU.alpha = Math.min(1, camelT * 1.5);
        const l = camelTrail[camelTrail.length - 1]; if (d > 0 && (!l || Math.hypot(l[0] - camelU.x, l[1] - camelU.z) > 1.3)) { camelTrail.push([camelU.x, camelU.z]); const u = (camelU.x + EXT) * PXM, v = (camelU.z + EXT) * PXM; trailB.circle(u, v, .5 * PXM).fill({ color: 0x241a0c, alpha: .55 }); trailB.circle(u, v, .32 * PXM).fill({ color: 0xf0c040, alpha: .95 }); } }
      else camelU.alpha = Math.max(0, camelU.alpha - dt);
    }
    for (const t of trees) t.see = lerp(t.see, t.seeTo, Math.min(1, dt * 6));
    for (const u of U) draw(u);
    for (let i = pending.length - 1; i >= 0; i--) { const p = pending[i]; p.t -= dt; if (p.t <= 0) { puffAt(p.x, p.z, heightAt(p.x, p.z), true, true); pending.splice(i, 1); } }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.age += dt; const k = p.age / p.life; if (k >= 1) { p.s.destroy(); parts.splice(i, 1); continue; } p.vy += (p.grav || 0) * dt; p.s.x += p.vx * dt; p.s.y += p.vy * dt; p.s.scale.set(p.s0 + p.g * k); p.s.alpha = p.a * Math.min(1, p.age * 6) * (1 - k); }
    for (const g of glints) { g.t += dt; if (g.t > g.life) { g.t = 0; g.respawn(); } const k = g.t / g.life; g.z += dt * .35; g.s.position.set((g.x + EXT) * PXM, (g.z + EXT) * PXM); g.s.scale.set(g.sc * 1.6, g.sc); g.s.alpha = RM ? .35 : Math.sin(k * Math.PI) ** 2 * .55; }
    }
    // light, rain, flash, fires
    if (light.t < 1) { light.t = Math.min(1, light.t + dt / 1.5); light.cur = [mixC(light.from[0], light.to[0], light.t), lerp(light.from[1], light.to[1], light.t)]; }
    const W = app.screen.width, H = app.screen.height;
    tint.width = W; tint.height = H; tint.tint = mixC(0xffffff, light.cur[0], clamp(light.cur[1] / .8, 0, 1)); tint.alpha = 1;
    const night = light.to === LIGHTS.night ? light.t : light.from[0] === LIGHTS.night[0] ? 1 - light.t : 0;
    if (scene === 'flight') FL.tick(dt, clock, night);
    fadeS.width = W; fadeS.height = H; fadeS.alpha = fade.v; fadeTxt.position.set(W / 2, H / 2);
    fireS.forEach((s, i) => { s.alpha = night * (.75 + .25 * Math.sin(clock * 6 + i)); s.scale.set((.9 + .1 * Math.sin(clock * 5 + i * 2)) * 1.1); });
    rain = lerp(rain, rainTo, Math.min(1, dt * 2)); rainG.clear();
    if (rain > .02) { const n = Math.floor(rain * drops.length); for (let i = 0; i < n; i++) { const d = drops[i]; const x = ((d[0] * W + (RM ? 0 : clock * 60 * d[2])) % (W + 40)) - 20, y = ((d[1] * H + (RM ? 0 : clock * 700 * d[2])) % (H + 40)) - 20; rainG.moveTo(x, y).lineTo(x - 4, y + 14); } rainG.stroke({ width: 1, color: 0xb4c4d8, alpha: .5 }); }
    flashS.width = W; flashS.height = H; if (flash.v > 0) { flashS.alpha = flash.v > .6 ? .75 : (Math.sin(flash.v * 30) > 0 ? .3 : 0); flash.v = Math.max(0, flash.v - dt * 1.8); } else flashS.alpha = 0;
    // labels
    { const boxes = [];
      for (const l of labs) { const fl = scene === 'flight', a = fl ? FL.anchor(l.at) : anchorOf(l.at); if (!a || (fl && !FL.seen(l.at))) { l.c.alpha = Math.max(0, l.c.alpha - dt * 3); if (!a) continue; } else l.c.alpha = Math.min(1, l.c.alpha + dt * 2.5); const p = fl ? ISO(a[0], a[1], a[2]) : ISO(a[0], a[1], heightAt(a[0], a[1]) + a[2]); const sx = world.position.x + p[0] * cam.z, sy = world.position.y + p[1] * cam.z;
        if (bridge) l.c.alpha = 0;
        if (l.place) l.c.position.set(sx - l.c.tw / 2, sy - l.c.th / 2); else boxes.push({ l, sx, sy, lift: 44 + 10 * cam.z }); }
      // stack unit labels that would overlap, nearest the ground first
      boxes.sort((p, q) => q.sy - p.sy);
      for (let i = 0; i < boxes.length; i++) { const A = boxes[i]; for (let k = 0; k < 4; k++) { let hit = false; for (let j = 0; j < i; j++) { const B = boxes[j], ay = A.sy - A.lift, by = B.sy - B.lift; if (Math.abs(A.sx - B.sx) < (A.l.c.tw + B.l.c.tw) / 2 + 18 && Math.abs(ay - by) < A.l.c.th + 16) { A.lift = A.sy - by + A.l.c.th + 16; hit = true; } } if (!hit) break; } }
      for (const { l, sx, sy, lift } of boxes) { l.c.position.set(sx - l.c.tw / 2, sy - lift - l.c.th); l.c.ln.clear(); l.c.ln.moveTo(l.c.tw / 2, l.c.th + 7).lineTo(l.c.tw / 2, lift + l.c.th - 4).stroke({ width: 1.5, color: COL[l.kind], alpha: .9 }); }
    }
    drawArrows(dt);
    miniT -= dt; if (miniT <= 0) { miniT = .12; drawMini(); }
  });
  return () => { for (const off of offs) off(); app.destroy(true, { children: true, texture: true }); };
}
