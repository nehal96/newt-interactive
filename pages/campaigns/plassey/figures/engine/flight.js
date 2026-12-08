/* The flight: the regional map, its fog of war and the second chapter's steps. */
import * as PIXI from 'pixi.js';
import { S, C45, C30, ISO, clamp, lerp, sstep, rnd, setSeed, mr, RM, dirOf, SUNV, cr, segDist, vnoise, fbm, texture } from './core';
import { E0, N0, EXT } from './battle';

const KF = 2, FE0 = -20, FN0 = 28;                     // 1 km of country = 2 m of diorama
const RK = (E, N) => [((E - FE0) - (N - FN0)) * C45 * KF, (-(E - FE0) - (N - FN0)) * C45 * KF];
const REXT = 185, RPXM = 8, RTS = REXT * 2 * RPXM, RLN = REXT * 2;   // terrain canvas; 1 m mask cells
const rkp = a => a.map(p => RK(p[0], p[1]));
const BD = [0.28, -43.56], BKM = (E, N) => [E + BD[0], N + BD[1]];   // the battle diorama's km grid placed at Plassey
const GANGES = cr(rkp([[-41, 132], [-41, 112], [-40, 100], [-39.5, 95], [-38, 88], [-35, 76], [-33, 66], [-28, 52], [-23, 40], [-18, 34], [-8, 28], [2, 22], [12, 18], [24, 14], [36, 10], [54, 5]]), 6);
const BHAG = cr(rkp([[-19.5, 34.5], [-16, 27], [-12, 20], [-9, 13], [-6, 7], [-4.5, 2], [-4.5, -3], [-6, -9], [-4.5, -16], [-3, -23], [-5, -30], [-7.5, -36], [-6.2, -43], [-4.5, -50], [-6, -58], [-7, -68]]), 6);
const GW = [5.0, 6.8, 9.0], BW = [2.2, 3.4, 4.9];       // deep, shallow, sand half-widths in metres
const FROADS = [cr(rkp([[0.5, -42.5], [1.5, -34], [0.5, -24], [1.5, -14], [2, -8], [3.5, -4.5]]), 8), cr(rkp([[6, 7], [9, 9], [12.5, 10.5], [14, 11]]), 8), cr(rkp([[1, -1], [4, 0.5], [9, 0], [12, -1]]), 6), cr(rkp([[6, -5], [6.5, 0], [6, 6]]), 6)];
const FP = { plassey: [0.6, -42.6], lodge: [-0.19, -43.2], msd: [7, 0], palace: [3.2, 3.2], mosque: [13.5, -3.5], khush: [-9.6, -1.2], bhag: [14.5, 10.5], raj: [-48.5, 98], land: [-35, 95.3], hut: [-31.4, 99.6], hills: [-63, 100], camp: [2.5, -39.5] };
const HILLS = [[RK(-63, 101), 26, 9], [RK(-57, 88), 15, 5.5], [RK(-66, 112), 15, 6]];
const fnh = vnoise(97);
function heightF(x, z) { let h = 0; for (const [p, r, a] of HILLS) { const d = Math.hypot(x - p[0], z - p[1]) / r; if (d < 1.6) h += a * Math.exp(-d * d * 1.6); } return h ? h * (.55 + .9 * fbm(fnh, x / 9, z / 9, 3)) : 0; }
function dfield(pts, maxD) {
  const D = new Float32Array(RLN * RLN).fill(maxD);
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - maxD + REXT)), x1 = Math.min(RLN - 1, Math.ceil(Math.max(ax, bx) + maxD + REXT));
    const z0 = Math.max(0, Math.floor(Math.min(az, bz) - maxD + REXT)), z1 = Math.min(RLN - 1, Math.ceil(Math.max(az, bz) + maxD + REXT));
    for (let j = z0; j <= z1; j++) { const z = j + .5 - REXT; for (let i = x0; i <= x1; i++) { const x = i + .5 - REXT, t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1), ex = ax + dx * t - x, ez = az + dz * t - z, d = Math.sqrt(ex * ex + ez * ez), q = j * RLN + i; if (d < D[q]) D[q] = d; } }
  }
  return D;
}
const cellOf = (x, z) => { const i = Math.floor(x + REXT), j = Math.floor(z + REXT); return i < 0 || j < 0 || i >= RLN || j >= RLN ? -1 : j * RLN + i; };

/* the story's second chapter. cam: [E, N, zoom] in km; actors move along paths in km */
const C = (o) => o;
const FSTEPS = [
  { scene: 'flight', when: '24 June 1757', light: 'morning', cam: [0.9, -41.8, .62], follow: 'siraj', title: 'Back to Murshidabad',
    html: `<p>Siraj reached his capital, Murshidabad, early the next morning.</p><p>Later that morning a nervous Mir Jafar presented himself at the English camp. When the guard turned out in his honour, he started back in fear. Clive embraced him and saluted him as the new Governor of Bengal.</p><p class="note">This map is compressed too: about 2 metres of diorama stand for each kilometre, and towns and boats are drawn far larger than life. The dark is country Siraj's party has not yet passed through. It lifts as they move.</p>`,
    actors: [C({ id: 'siraj', type: 'camel', side: 'N', path: [BKM(1.1, 3.0), [1.5, -34], [0.5, -24], [1.5, -14], [2, -8], [3.5, -4.5], [4.2, 0.5]], speed: 13, vision: 26, delay: 2.6, trail: 1 }),
      ...[0, 1, 2, 3, 4].map(i => C({ type: 'euro', side: 'C', at: [2 + i * .55, -38.6 - (i % 2) * .4], face: [3.6, -40.6] })),
      C({ id: 'mj', type: 'jcav', side: 'J', at: [3.8, -40.8], face: [2.5, -38.8] }), C({ type: 'jinf', side: 'J', at: [4.6, -41.2], face: [2.5, -38.8] }), C({ type: 'jinf', side: 'J', at: [4.2, -41.8], face: [2.5, -38.8] })],
    labels: [['Siraj ud-Daula', '@siraj', 'N'], ['Clive salutes Mir Jafar', '@mj', 'J'], ['Battlefield, 23 June', RK(...BKM(0.2, -1.1)), 'i'], ['Murshidabad', RK(7, 6.5), 'i'], ['Bhagirathi (Hughli)', RK(-9.5, -16), 'r']] },
  { scene: 'flight', when: '24–25 June, 3 a.m.', light: 'night', cam: [6, 3, .7], follow: 'convoy', title: 'Alone in the palace',
    html: `<p>Ghulam Hussain Khan says Siraj spent a whole day in the palace <span class="q">"without a single companion to speak to."</span></p><p>In the dead of night he put his consort, Lutf un-Nissa, and a few favourites into covered carriages loaded with gold and jewels, took elephants with his best baggage, and left at three in the morning.</p><p class="note">Clive's report tells it differently: Siraj left at midnight with only two or three attendants.</p>`,
    actors: (() => { const path = [[3.5, 6], [6, 7], [9, 9], [12.5, 10.5], [14, 11]]; return [C({ id: 'convoy', type: 'palki', side: 'N', path, speed: 3.2, vision: 22, torch: 1, trail: 1 }), C({ type: 'cart', side: 'N', path, speed: 3.2, gap: 6.5 }), C({ type: 'cart', side: 'N', path, speed: 3.2, gap: 12.5, torch: 1 }), C({ type: 'ele', side: 'N', path, speed: 3.2, gap: 19.5 }), C({ type: 'ele', side: 'N', path, speed: 3.2, gap: 26.5, torch: 1 })]; })(),
    labels: [['Siraj ud-Daula and his household', '@convoy', 'N'], ['Palace', RK(3.2, 8.4), 'i'], ['Bhagwangola', RK(16.5, 8.5), 'i']] },
  { scene: 'flight', when: 'Late June', light: 'day', cam: [12, 14, .42], follow: 'boat', title: 'Upriver',
    html: `<p>At Bhagwangola, where boats were always kept ready, he embarked and headed up the Ganges.</p><p>Behind him, Mir Jafar's son Miran was searching Bengal for him at the Jagat Seths' insistence. One account has Siraj travelling in plain clothes, attended only by his favourite concubine and a eunuch.</p>`,
    actors: (() => { const up = [[13, 15.5], [2, 21], [-8, 27], [-18, 33.5], [-23, 40], [-28, 52], [-33, 66], [-35, 76], [-38, 88], [-38.6, 93], [-37.6, 95.3]]; const R = (id, path) => [0, 1, 2].map(i => C({ id: i ? undefined : id, type: 'jcav', side: 'J', path, speed: 9, gap: i * 2.4, lat: (i - 1) * 1.2, vision: 18, delay: 1.5 })); return [C({ id: 'boat', type: 'boat', side: 'N', path: up, speed: 26, vision: 28, trail: 1 }), C({ type: 'barge', side: 'N', path: up, speed: 26, gap: 8 }), ...R('miran', [[7, 0], [12, -4], [20, -9], [28, -16]]), ...R(null, [[5, -3], [3, -12], [1.5, -20], [1, -28]]), ...R(null, [[4, 3], [0, 8], [-3, 15], [-6, 22]])]; })(),
    labels: [['Siraj ud-Daula', '@boat', 'N'], ["Miran's horsemen", '@miran', 'J'], ['Bhagwangola', RK(16.5, 8.5), 'i'], ['Ganges', RK(28, 18.5), 'r'], ['Murshidabad', RK(7, 6.5), 'i']] },
  { scene: 'flight', when: 'Two days later', light: 'day', cam: [-37, 95.5, .78], title: 'Khichri opposite Rajmahal',
    html: `<p>On the shore opposite Rajmahal he landed for about an hour to cook khichri, rice and lentils, for himself, his daughter and the women. None of them had eaten for three days and nights.</p><p>A fakir named Shah Dana lived nearby. Siraj had wronged him during his years in power. Shah Dana helped prepare the food and quietly sent a message across the water.</p>`,
    actors: [C({ type: 'boat', side: 'N', at: [-37.6, 95.3], face: [-38, 100] }), C({ id: 'party', type: 'siraj', side: 'N', at: [-34.6, 95.9], face: [-34.4, 94.6], vision: 22 }), C({ type: 'woman', side: 'N', at: [-34.1, 95.0], face: [-34.4, 94.6] }), C({ type: 'woman2', side: 'N', at: [-34.9, 94.6], face: [-34.4, 94.6] }), C({ type: 'woman', side: 'N', at: [-33.9, 94.2], face: [-34.4, 94.6] }),
      C({ id: 'dana', type: 'fakir', side: 'J', path: [[-31.8, 98.6], [-33.4, 96.6], [-33.0, 97.6], [-35.4, 97.9], [-36.6, 98.0]], speed: .7, delay: 1 }), C({ id: 'msg', type: 'barge', side: 'J', path: [[-36.8, 97.6], [-40, 98.2], [-43.2, 98.4]], speed: 2.4, delay: 4.5, vision: 16 })],
    fire: [-34.4, 94.6],
    labels: [['Siraj ud-Daula', '@party', 'N'], ["Shah Dana's hut", RK(-31.4, 100.6), 'J'], ['Word sent across the river', '@msg', 'J'], ['Rajmahal', RK(-50, 103.5), 'i'], ['Rajmahal hills', RK(-63, 107), 'i']] },
  { scene: 'flight', when: 'Early July', light: 'day', cam: [-38.5, 96, .66], title: 'Taken',
    html: `<p>Mir Qasim, Mir Jafar's son-in-law, crossed the river with armed men and surrounded the party.</p><p>He took Siraj, his family and his jewels, and brought them back downriver to Murshidabad as prisoners.</p>`,
    actors: (() => { const party = [C({ type: 'boat', side: 'N', at: [-37.6, 95.3], face: [-38, 100] }), C({ id: 'party', type: 'siraj', side: 'N', at: [-34.6, 95.9], face: [-36, 96.5] }), C({ type: 'woman', side: 'N', at: [-34.1, 95.0], face: [-36, 96.5] }), C({ type: 'woman2', side: 'N', at: [-34.9, 94.6], face: [-36, 96.5] }), C({ type: 'woman', side: 'N', at: [-33.9, 94.2], face: [-36, 96.5] })];
      const boats = [0, 1, 2].map(i => C({ id: i ? undefined : 'mq', type: 'boatq', side: 'J', path: [[-44.6, 96.6 + i * 1.6], [-41, 96.2 + i * 1.3], [-37.4, 96.4 + i * 1.1]], speed: 2.6, vision: 20 }));
      const ring = []; for (let i = 0; i < 9; i++) { const a = -0.3 + i / 8 * 4.6, cx = -34.4, cy = 95.1; ring.push(C({ type: 'jinf', side: 'J', path: [[-36.6, 96.6 + (i % 3) * .9], [cx + Math.cos(a) * 1.9, cy + Math.sin(a) * 1.6]], speed: 1.1, delay: 4.3 + i * .12, face: [cx, cy] })); }
      return [...party, ...boats, ...ring]; })(),
    labels: [["Mir Qasim's men", '@mq', 'J'], ['Siraj ud-Daula', '@party', 'N'], ['Rajmahal', RK(-50, 103.5), 'i']],
    trailAfter: [[-37, 93], [-35.5, 78], [-31, 60], [-21, 36], [-12, 21], [-6, 9], [-2, 3]],
    arrows: [[[-37, 93], [-35.5, 78], [-31, 60], [-21, 36], [-12, 21], [-6, 9], [-2, 3], 'J']] },
  { scene: 'flight', when: 'Early July', light: 'dusk', cam: [7, 1, .82], title: 'Mahmedy Beg',
    html: `<p>Two or three hours after Siraj arrived, a man named Mahmedy Beg came to kill him. Siraj asked whether that was why he had come, and he said yes. Siraj prayed, then asked: <span class="q">"They are not then satisfied with my being willing to retire into some corner, there to end my days with a pension?"</span></p><p>He was cut down before he could say more. His body was thrown across an elephant and carried through the city. He was twenty-five.</p>`,
    actors: (() => { const a = [C({ id: 'ele', type: 'ele', side: 'J', path: [[2.4, -0.6], [4, 0.5], [9, 0], [11.5, -1]], speed: 1.15, delay: .6 })]; const st = E => E < 4 ? lerp(-1, .5, (E - 1) / 3) : E < 9 ? lerp(.5, 0, (E - 4) / 5) : lerp(0, -1, (E - 9) / 3); setSeed(404); for (let i = 0; i < 16; i++) { const E = 4.4 + i * .44 + (rnd() - .5) * .2, sd = i % 2 ? 1 : -1, N0 = st(E); a.push(C({ type: i % 5 === 3 ? 'woman' : i % 7 === 2 ? 'woman2' : 'townsman', side: 'T', at: [E, N0 + sd * (.95 + rnd() * .25)], face: [E, N0] })); } return a; })(),
    labels: [['Carried through the city', '@ele', 'J'], ['Murshidabad', RK(7, 6.5), 'i']] },
  { scene: 'flight', when: 'Shortly afterwards', light: 'clearing', cam: [-5, 0.5, .72], title: 'The women of the house',
    html: `<p>Miran then had the women of Aliverdi Khan's house killed. About seventy Begums were rowed out into the middle of the Hughli and their boat was sunk. The rest were poisoned. They were buried in a long line of graves beside Aliverdi Khan in the Khushbagh garden, across the river from Murshidabad.</p><p>Lutf un-Nissa was spared. When Miran and his father both asked to marry her, she answered: <span class="q">"having ridden an elephant before, I cannot now agree to ride an ass."</span></p>`,
    actors: [C({ id: 'lutf', type: 'woman', side: 'N', at: [0.6, -1.0], face: [-4, -1] }), C({ type: 'woman2', side: 'N', at: [1.0, -1.6], face: [-4, -1] })], reveal: [[-9.6, -1.2, 24]],
    labels: [['Khushbagh: Aliverdi Khan and his household', RK(-9.6, -6.2), 'i'], ['Lutf un-Nissa, spared', '@lutf', 'N'], ['Hughli', RK(-5.6, -11), 'r']] },
  { scene: 'flight', when: '7 July 1757', light: 'day', cam: [-2, -8, .5], follow: 'b12', title: 'Two hundred boats',
    html: `<p>On the day Siraj's remains were paraded through Murshidabad, Clive got his money. The first instalment, Rs75 lakh or nearly a million pounds, was loaded onto 200 boats and sent down the river to Calcutta under an armed escort.</p><p>The whole windfall came to about £232 million in today's money. £22 million of it was reserved for Clive.</p><p class="note">Each boat drawn stands for five.</p>`,
    actors: (() => { const path = [[-4.4, 2], [-4.6, -3], [-6, -9], [-4.5, -16], [-3, -23], [-5, -30], [-7.5, -36], [-6.2, -43], [-4.5, -50], [-6, -58], [-7, -70]]; const a = []; for (let i = 0; i < 40; i++) a.push(C({ id: i === 12 ? 'b12' : i === 0 ? 'lead' : undefined, type: i % 4 === 0 ? 'boatq' : 'barge', side: i % 4 === 0 ? 'C' : 'N', path, speed: 5.2, gap: i * 3.6, lat: (i % 3 - 1) * 1.05, vision: i % 6 === 0 ? 18 : 0 })); return a; })(),
    labels: [['Rs75 lakh for the Company', '@b12', 'C'], ['Murshidabad', RK(7, 6.5), 'i'], ['Plassey', RK(-2, -46), 'i']],
    arrows: [[[-6, -48], [-5.2, -56], [-6.4, -66], 'C']] },
  { scene: 'flight', when: 'Notes', light: 'day', cam: [-16, 26, .2], title: 'Notes and sources',
    html: `<p>Every fact here comes from chapter 3 of William Dalrymple, <cite>The Anarchy: The Relentless Rise of the East India Company</cite> (Bloomsbury, 2019). The quotations are from the 18th-century sources Dalrymple uses: Ghulam Hussain Khan's <cite>Seir Mutaqherin</cite> (1790), Robert Clive's letters and battle report, and Mir Jafar's note to Clive.</p><h3>Reading the battle</h3><ul><li>Each standing figure is about 100 men: 30 for the Company (8 European, 22 sepoy) and 500 for the Nawab (350 infantry, 150 cavalry). The totals are Clive's.</li><li>Guns are drawn one for one: 8 for the Company and 53 for the Nawab, four of them crewed by French gunners.</li><li>The book gives totals, not the split between the Nawab's commanders, so the size of each division is illustrative. Mir Madan's 5,000 horse are the exception.</li><li>Positions are schematic. They follow the book's description of a grove with a mud bank, a lodge in a bend of the river, guns spread around the grove and an entrenched camp to the north.</li></ul><h3>Reading the flight</h3><ul><li>The regional map is compressed about 500 times, and buildings and boats are drawn many times too large. Places are in their true directions from one another.</li><li>The Bhagirathi is the western branch of the Ganges. It leaves the main river north of Murshidabad and runs south past Plassey; lower down it is called the Hughli. Both rivers are drawn approximately on their modern courses, and both have moved since 1757.</li><li>The routes are drawn from the book's places, not from a recorded track. The book does not say which road Siraj took to Bhagwangola.</li></ul><h3>Where the sources disagree</h3><ul><li>One passage in the edition used dates the morning of the battle to 22 June. The standard date, used here, is 23 June 1757.</li><li>Ghulam Hussain Khan has Siraj leave Murshidabad at 3 a.m. with his consort and loaded carriages. Clive has him leave at midnight with two or three attendants.</li><li>The capture and killing are dated only loosely in the book. The parade of his remains is dated 7 July.</li></ul>`,
    actors: [], labels: [['Battlefield', RK(...BKM(0.2, -1.1)), 'i'], ['Rajmahal', RK(-50, 103.5), 'i'], ['Bhagwangola', RK(16.5, 8.5), 'i'], ['Murshidabad', RK(7, 6.5), 'i'], ['Ganges', RK(28, 18.5), 'r'], ['Bhagirathi (Hughli)', RK(-9.5, -16), 'r']] }
];

/* builds the regional map on first use */
function makeFlight(env) {
  const { TEX, meta, glowTex, smokeTex } = env;
  /* ---- fields ---- */
  const dG = dfield(GANGES, 16), dB = dfield(BHAG, 12), dRd = new Float32Array(RLN * RLN).fill(6);
  for (const r of FROADS) { const d = dfield(r, 6); for (let q = 0; q < d.length; q++) if (d[q] < dRd[q]) dRd[q] = d[q]; }
  const water = (x, z) => { const q = cellOf(x, z); return q < 0 ? 0 : Math.min(dG[q] - GW[2], dB[q] - BW[2]); };   // < 0 means sand or water
  const TOWNS = [[RK(7.5, 0.5), 21], [RK(-49.5, 98.5), 9], [RK(14.5, 9.6), 7], [RK(...BKM(0.5, 0.7)), 9], [RK(-9.6, -1.2), 9]];
  setSeed(501); const VILL = [];
  for (let k = 0; k < 400 && VILL.length < 22; k++) { const x = (rnd() * 2 - 1) * (REXT - 22), z = (rnd() * 2 - 1) * (REXT - 22); if (water(x, z) < 9 || heightF(x, z) > 1.2) continue; if (TOWNS.some(([p, r]) => Math.hypot(x - p[0], z - p[1]) < r + 14) || VILL.some(v => Math.hypot(x - v[0], z - v[1]) < 30)) continue; let near = false; for (const r of FROADS) if (segDist(r, x, z) < 6) near = true; if (near) continue; VILL.push([x, z]); }
  const STORY = [RK(...FP.land), RK(...FP.hut), RK(...FP.camp), RK(0.6, -1.3), RK(-34.4, 94.6)];
  const busy = (x, z, m = 0) => STORY.some(p => Math.hypot(x - p[0], z - p[1]) < 7 + m) || TOWNS.some(([p, r]) => Math.hypot(x - p[0], z - p[1]) < r + m);

  /* ---- terrain ---- */
  const cv = document.createElement('canvas'); cv.width = cv.height = RTS; const g = cv.getContext('2d');
  const P = (x, z) => [(x + REXT) * RPXM, (z + REXT) * RPXM];
  const tex = { grass: texture(3, '#5c7a30', '#86a24a', { clump: .14, blades: 900 }), forest: texture(5, '#3a5220', '#50692a', { clump: .16, litter: 700 }), hill: texture(37, '#7a6a40', '#9a8858', { pebbles: 900 }), dirt: texture(11, '#8b6a40', '#b08b58', { pebbles: 700 }), sand: texture(13, '#c4aa74', '#dcc690', { ripple: 1, grain: .08 }), shallow: texture(17, '#4a879c', '#64a1b3', { grain: .05 }), deep: texture(19, '#2a5a80', '#3a6d93', { grain: .04 }) };
  const pat = k => g.createPattern(tex[k], 'repeat');
  const nj = vnoise(123), nf = vnoise(129), nlf = vnoise(131);
  const F = {}; for (const k of ['forest', 'hill', 'dirt', 'sand', 'shallow', 'deep', 'edge']) F[k] = new Float32Array(RLN * RLN);
  const H = new Float32Array(RLN * RLN), farm = new Uint8Array(RLN * RLN), wpts = [];
  for (let j = 0; j < RLN; j++) for (let i = 0; i < RLN; i++) {
    const x = i + .5 - REXT, z = j + .5 - REXT, q = j * RLN + i;
    const jit = (fbm(nj, x / 5, z / 5, 3) - .5) * 2.4, jit2 = (fbm(nj, x / 2 + 40, z / 2, 2) - .5) * 1.2;
    const g1 = dG[q] + jit2 * .5, b1 = dB[q] + jit2 * .35;
    F.deep[q] = Math.max(sstep(GW[0] + .6, GW[0] - .2, g1), sstep(BW[0] + .5, BW[0] - .2, b1));
    F.shallow[q] = Math.max(sstep(GW[1] + .6, GW[1] - .2, g1), sstep(BW[1] + .5, BW[1] - .2, b1));
    F.sand[q] = Math.max(sstep(GW[2] + .9, GW[2] - .4, dG[q] + jit), sstep(BW[2] + .7, BW[2] - .3, dB[q] + jit * .6));
    const hh = heightF(x, z); F.hill[q] = sstep(1.2, 3.2, hh + jit * .5);
    F.forest[q] = Math.max(sstep(.4, 1.6, hh + jit * .4) * (1 - F.hill[q] * .6), sstep(.62, .7, fbm(nf, x / 26, z / 26, 3) + jit * .02) * (1 - F.sand[q]));
    let dt = sstep(1.5, .8, dRd[q] + jit2 * .3);
    for (const [p, r] of TOWNS) dt = Math.max(dt, sstep(r + 1, r - 2.5, Math.hypot(x - p[0], z - p[1]) + jit));
    for (const v of VILL) dt = Math.max(dt, sstep(8, 5.5, Math.hypot(x - v[0], z - v[1]) + jit));
    F.dirt[q] = dt;
    F.edge[q] = 1 - sstep(REXT - 12, REXT - 1, Math.max(Math.abs(x), Math.abs(z)) + jit * 1.2);
    H[q] = hh + (fbm(nlf, x / 14, z / 14, 3) - .5) * .9 - sstep(GW[2] + 2, GW[0], dG[q]) * 1.2 - sstep(BW[2] + 1.5, BW[0], dB[q]) * .8;
    if (F.shallow[q] > .7 && (i + j) % 2 === 0) wpts.push([x, z]);
  }
  // farm plots: patchy fields away from rivers, hills, towns and woods
  const plots = []; setSeed(541);
  const okP = (x, z) => { const q = cellOf(x, z); if (q < 0 || F.edge[q] < 1) return false; return water(x, z) > 1.5 && F.hill[q] < .05 && F.forest[q] < .2 && F.dirt[q] < .1 && heightF(x, z) < .5 && !busy(x, z, 2); };
  for (let gx = -REXT; gx < REXT; gx += 9) for (let gz = -REXT; gz < REXT; gz += 9) { const cx = gx + 4.5, cz = gz + 4.5; if (fbm(nf, cx / 40 + 7, cz / 40, 2) < .47) continue; if (![[0, 0], [-4, -4], [4, -4], [-4, 4], [4, 4]].every(([a, b]) => okP(cx + a, cz + b))) continue; const r = rnd(); plots.push([gx + .55, gz + .55, 7.9, r < .38 ? 'young' : r < .6 ? 'flooded' : r < .84 ? 'ripe' : 'stubble', rnd() < .5]); }
  for (const p of plots) for (let z = p[1]; z < p[1] + p[2]; z += 1) for (let x = p[0]; x < p[0] + p[2]; x += 1) { const q = cellOf(x, z); if (q >= 0) farm[q] = 1; }
  g.fillStyle = pat('grass'); g.fillRect(0, 0, RTS, RTS);
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = RTS; const tg = tmp.getContext('2d');
  const mk = document.createElement('canvas'); mk.width = mk.height = RLN; const mg = mk.getContext('2d'); const mid = mg.createImageData(RLN, RLN);
  const layer = k => { const a = F[k]; for (let q = 0; q < a.length; q++) { mid.data[q * 4] = mid.data[q * 4 + 1] = mid.data[q * 4 + 2] = 255; mid.data[q * 4 + 3] = clamp(a[q], 0, 1) * 255; } mg.putImageData(mid, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, RTS, RTS); tg.fillStyle = pat(k); tg.fillRect(0, 0, RTS, RTS); tg.globalCompositeOperation = 'destination-in'; tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'high'; tg.drawImage(mk, 0, 0, RTS, RTS); g.drawImage(tmp, 0, 0); };
  layer('forest'); layer('hill'); layer('dirt');
  const FC = { young: ['#7fa443', '#97b955', 'rgba(52,80,22,.55)'], flooded: ['#6e9893', '#7fa8a0', 'rgba(64,110,40,.75)'], ripe: ['#c4ab52', '#d6bf66', 'rgba(140,110,40,.5)'], stubble: ['#a68f5a', '#b49d66', 'rgba(110,88,50,.55)'] };
  for (const [x0, z0, w, kind, alongX] of plots) {
    const [a, b] = P(x0, z0), s = w * RPXM, c = FC[kind];
    const gr = g.createLinearGradient(a, b, a + s, b + s); gr.addColorStop(0, c[1]); gr.addColorStop(1, c[0]); g.fillStyle = gr; g.fillRect(a, b, s, s);
    g.save(); g.beginPath(); g.rect(a, b, s, s); g.clip(); g.strokeStyle = c[2]; g.lineWidth = kind === 'flooded' ? 1.2 : 1.6; if (kind !== 'young' && kind !== 'ripe') g.setLineDash([2, 3]);
    g.beginPath(); for (let t = 4; t < s; t += 6) { if (alongX) { g.moveTo(a, b + t); g.lineTo(a + s, b + t); } else { g.moveTo(a + t, b); g.lineTo(a + t, b + s); } } g.stroke(); g.setLineDash([]); g.restore();
    const bw = .45 * RPXM; g.fillStyle = '#a98c5c'; g.fillRect(a - bw, b - bw, s + 2 * bw, bw); g.fillRect(a - bw, b + s, s + 2 * bw, bw); g.fillRect(a - bw, b, bw, s); g.fillRect(a + s, b, bw, s);
    g.fillStyle = 'rgba(255,240,200,.35)'; g.fillRect(a - bw, b - bw, bw * .45, s + 2 * bw); g.fillStyle = 'rgba(50,35,15,.35)'; g.fillRect(a + s, b - bw, bw * .5, s + 2 * bw);
  }
  layer('sand'); layer('shallow'); layer('deep');
  // foam along both banks
  setSeed(177); g.fillStyle = 'rgba(240,248,245,.3)';
  for (const [R, w] of [[GANGES, GW[1] - .3], [BHAG, BW[1] - .2]]) for (let i = 1; i < R.length - 1; i++) { const [x, z] = R[i], dx = R[i + 1][0] - R[i - 1][0], dz = R[i + 1][1] - R[i - 1][1], l = Math.hypot(dx, dz) || 1; for (const sd of [-1, 1]) { if (rnd() < .3) continue; const [u, v] = P(x - dz / l * w * sd, z + dx / l * w * sd); g.beginPath(); g.ellipse(u, v, 6 + rnd() * 8, 1.8, Math.atan2(dz, dx), 0, 7); g.fill(); } }
  // hillshade with the baker's sun
  { const id = mg.createImageData(RLN, RLN), d = id.data;
    for (let j = 0; j < RLN; j++) for (let i = 0; i < RLN; i++) { const q = j * RLN + i; const hx = (H[j * RLN + Math.min(RLN - 1, i + 1)] - H[j * RLN + Math.max(0, i - 1)]) / 2, hz = (H[Math.min(RLN - 1, j + 1) * RLN + i] - H[Math.max(0, j - 1) * RLN + i]) / 2; const n = [-hx, 1, -hz], l = Math.hypot(...n); const sh = (n[0] * SUNV[0] + n[1] * SUNV[1] + n[2] * SUNV[2]) / l / SUNV[1]; const b = (sh - 1) * 2.6 + (fbm(nlf, i / 20, j / 20, 3) - .5) * .2;
      if (b > 0) { d[q * 4] = 255; d[q * 4 + 1] = 248; d[q * 4 + 2] = 220; d[q * 4 + 3] = Math.min(.5, b) * 255; } else { d[q * 4] = 30; d[q * 4 + 1] = 22; d[q * 4 + 2] = 8; d[q * 4 + 3] = Math.min(.62, -b) * 255; } }
    mg.putImageData(id, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(mk, 0, 0, RTS, RTS); }
  setSeed(191);
  for (let i = 0; i < 52000; i++) { const x = -REXT + rnd() * REXT * 2, z = -REXT + rnd() * REXT * 2, q = cellOf(x, z); if (q < 0 || farm[q] || F.dirt[q] > .3 || F.sand[q] > .3 || F.hill[q] > .6) continue; const [u, v] = P(x, z); g.strokeStyle = F.forest[q] > .5 ? (rnd() < .5 ? 'rgba(24,40,10,.6)' : 'rgba(90,120,50,.5)') : (rnd() < .55 ? 'rgba(42,66,18,.65)' : 'rgba(150,175,80,.55)'); g.lineWidth = 1; g.beginPath(); g.moveTo(u, v); g.lineTo(u - 1.2, v - 3); g.moveTo(u, v); g.lineTo(u + .6, v - 3.6); g.moveTo(u, v); g.lineTo(u + 1.8, v - 2.4); g.stroke(); }
  for (let i = 0; i < 2600; i++) { const x = -REXT + rnd() * REXT * 2, z = -REXT + rnd() * REXT * 2, q = cellOf(x, z); if (q < 0 || farm[q] || F.dirt[q] > .3 || F.sand[q] > .3 || F.forest[q] > .5 || F.hill[q] > .3) continue; const [u, v] = P(x, z); g.fillStyle = rnd() < .6 ? '#ead25a' : '#f4efe2'; g.beginPath(); g.arc(u, v, 1, 0, 7); g.fill(); }
  { const id = mg.createImageData(RLN, RLN); for (let q = 0; q < RLN * RLN; q++) id.data[q * 4 + 3] = F.edge[q] * 255; mg.putImageData(id, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(mk, 0, 0, RTS, RTS); g.globalCompositeOperation = 'source-over'; }
  tmp.width = tmp.height = 1;

  /* ---- layers ---- */
  const world = new PIXI.Container();
  let gtex; try { gtex = new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: cv, autoGenerateMipmaps: true }) }); } catch (e) { gtex = PIXI.Texture.from(cv); }
  const gm = (ppm, ext) => new PIXI.Matrix(C45 * S / ppm, C30 * S / ppm, -C45 * S / ppm, C30 * S / ppm, 0, -2 * ext * C30 * S);
  const groundC = new PIXI.Container(); groundC.setFromMatrix(gm(RPXM, REXT)); groundC.addChild(new PIXI.Sprite(gtex)); world.addChild(groundC);
  const fieldG = new PIXI.Graphics(); groundC.addChild(fieldG);
  { // dashed outline of the battle diorama's ground
    const KMb = 45, cn = [[-EXT, -EXT], [EXT, -EXT], [EXT, EXT], [-EXT, EXT]].map(([x, z]) => { const E = E0 + (x - z) / (2 * C45 * KMb), N = N0 - (x + z) / (2 * C45 * KMb); const p = RK(...BKM(E, N)); return [(p[0] + REXT) * RPXM, (p[1] + REXT) * RPXM]; });
    for (let i = 0; i < 4; i++) { const a = cn[i], b = cn[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / 14); for (let k = 0; k < n; k += 2) { const t0 = k / n, t1 = (k + 1) / n; fieldG.moveTo(lerp(a[0], b[0], t0), lerp(a[1], b[1], t0)).lineTo(lerp(a[0], b[0], t1), lerp(a[1], b[1], t1)); } }
    fieldG.stroke({ width: 3, color: 0xfbf3e0, alpha: .75, cap: 'round' });
  }
  const trailG = new PIXI.Graphics(); groundC.addChild(trailG);
  const arrowsG = new PIXI.Graphics(); groundC.addChild(arrowsG);
  const glintTex = PIXI.Texture.from((() => { const c = document.createElement('canvas'); c.width = 48; c.height = 10; const x = c.getContext('2d'); const r = x.createRadialGradient(24, 5, 0, 24, 5, 24); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.save(); x.scale(1, .2); x.beginPath(); x.arc(24, 25, 24, 0, 7); x.fill(); x.restore(); return c; })());
  const glints = []; for (let i = 0; i < 220 && wpts.length; i++) { const s = new PIXI.Sprite(glintTex); s.anchor.set(.5); s.blendMode = 'add'; groundC.addChild(s); const gl = { s, t: mr() * 4, life: 2 + mr() * 2.5 }; gl.respawn = () => { const p = wpts[Math.floor(mr() * wpts.length)]; gl.x = p[0]; gl.z = p[1]; gl.sc = .5 + mr() * .8; }; gl.respawn(); glints.push(gl); }
  const shadowL = new PIXI.Container(); world.addChild(shadowL); if (PIXI.AlphaFilter) shadowL.filters = [new PIXI.AlphaFilter({ alpha: .38 })]; else shadowL.alpha = .38;
  const units = new PIXI.Container(); units.sortableChildren = true; world.addChild(units);
  const fxL = new PIXI.Container(); world.addChild(fxL);
  const glowL = new PIXI.Container(); world.addChild(glowL);
  // fog of war: a 1 px per metre canvas drawn over everything in ground space
  const exCv = document.createElement('canvas'); exCv.width = exCv.height = RLN; const exg = exCv.getContext('2d');
  const fogCv = document.createElement('canvas'); fogCv.width = fogCv.height = RLN; const fg = fogCv.getContext('2d');
  const EX = new Float32Array(RLN * RLN);
  const fogSrc = new PIXI.CanvasSource({ resource: fogCv }); const fogS = new PIXI.Sprite(new PIXI.Texture({ source: fogSrc }));
  const fogC = new PIXI.Container(); fogC.setFromMatrix(gm(1, REXT)); fogC.addChild(fogS); world.addChild(fogC);

  /* ---- sprites ---- */
  const U = [];
  function sprite(type, x, z, o = {}) { const m = meta[type]; if (!m) return null; const sp = new PIXI.Sprite(), sh = new PIXI.Sprite(); sp.anchor.set(m.anchor[0] / m.cell[0], m.anchor[1] / m.cell[1]); sh.anchor.copyFrom(sp.anchor); sp.scale.set(.5); sh.scale.set(.5); units.addChild(sp); shadowL.addChild(sh); const u = Object.assign({ type, m, F: TEX[type], x, z, dir: 0, anim: 'idle', t: mr() * 5, fps: 10, sp, sh, alpha: 1, ex: 0, h: heightF(x, z) }, o); U.push(u); return u; }
  function draw(u) {
    const n = u.m.anims[u.anim] || 1, d = u.m.dirs === 1 ? 0 : u.dir, f = Math.floor(u.t * u.fps) % n;
    u.sp.texture = u.F[`${u.anim}:${d}:${f}`] || u.F[`idle:${d}:0`]; u.sh.texture = u.F[`S:${u.anim}:${d}:0`] || u.F[`S:idle:${d}:0`];
    const p = ISO(u.x, u.z, u.h); u.sp.position.set(p[0], p[1]); u.sh.position.set(p[0], p[1]); u.sp.zIndex = p[1];
    const a = u.alpha * (u.actor ? 1 : u.ex) * api.allA * (u.inField ? api.fieldA : 1); u.sp.alpha = a; u.sh.alpha = a; u.sp.visible = u.sh.visible = a > .01;
  }
  // towns
  const at = (E, N) => RK(E, N);
  sprite('palace', ...at(...FP.palace)); sprite('mosque', ...at(...FP.mosque)); sprite('tombs', ...at(...FP.khush)); sprite('lodge', ...at(...FP.lodge));
  setSeed(611); const HS = ['house1', 'house2', 'house3'];
  const homes = (list, k) => list.forEach(([E, N], i) => sprite(HS[(i + k) % 3], ...at(E, N)));
  { const [cx, cz] = RK(7.5, 0.5), pal = RK(...FP.palace), mos = RK(...FP.mosque); let n = 0;
    const clear = (x, z) => !(Math.abs(x - pal[0]) < 11 && z > pal[1] - 8.5 && z < pal[1] + 10) && !(Math.abs(x - mos[0]) < 12 && z > mos[1] - 8 && z < mos[1] + 12.5) && water(x, z) > 2.5 && FROADS.every(r => segDist(r, x, z) > 4);
    for (let gx = -24; gx <= 24; gx += 7.6) for (let gz = -24; gz <= 24; gz += 7.4) { const x = cx + gx + (rnd() - .5) * 1.4, z = cz + gz + (rnd() - .5) * 1.4; if (Math.hypot(gx, gz) > 22 || !clear(x, z)) continue; sprite(HS[n++ % 3], x, z); } }
  homes([[-47.6, 95.2], [-50.4, 96.2], [-48.4, 99.4], [-51.4, 100], [-49.2, 102.6], [-46.8, 101.6]], 1);
  for (const [E, N] of [[13.2, 8.8], [16, 8.6], [15, 6.6], [17.2, 10.4], [12.6, 6.8]]) sprite(rnd() < .5 ? 'hut1' : 'hut2', ...at(E, N));
  for (const [E, N] of [[0.2, 1.8], [0.7, 2.2], [1.2, 1.75], [1.6, 2.25]]) sprite('tent', ...at(...BKM(E, N)));
  sprite('hut1', ...at(...FP.hut)); sprite('palm1', ...at(FP.hut[0] + 1.6, FP.hut[1] + 1.2)); sprite('bamboo', ...at(FP.hut[0] + 1.4, FP.hut[1] - 1.6));
  for (const [E, N] of [[-0.1, -0.1], [0.45, -0.15], [0.2, 0.05], [-0.3, -0.5], [0.8, -0.4]].map(p => BKM(...p))) sprite(['mango1', 'mango2', 'mango3', 'mango4'][Math.floor(rnd() * 4)], ...at(E, N));
  for (const [E, N] of [[-12, -4.6], [-12.6, 2.2], [-7.4, 3.4], [-6.6, -5.8]]) sprite(rnd() < .5 ? 'palm1' : 'palm2', ...at(E, N));
  // moored boats at the ghats
  for (const [E, N, d] of [[12.4, 14.4, 2], [15.8, 13.8, 6], [-3.8, 4.6, 0], [-44.4, 96.2, 2]]) { const u = sprite('barge', ...at(E, N)); if (u) { u.dir = d; u.h = 0; } }
  // villages and trees
  for (const v of VILL) { const n = 3 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) { const a = rnd() * 6.28, r = 2.2 + rnd() * 3.2; sprite(rnd() < .5 ? 'hut1' : 'hut2', v[0] + Math.cos(a) * r, v[1] + Math.sin(a) * r); } sprite('hay', v[0] + 3.5, v[1] - 2); sprite(rnd() < .5 ? 'banyan' : 'bamboo', v[0] - 5, v[1] + 3.5); for (let i = 0; i < 4; i++) { const a = rnd() * 6.28, r = 8 + rnd() * 4; sprite(['mango1', 'mango2', 'palm1', 'palm2'][i], v[0] + Math.cos(a) * r, v[1] + Math.sin(a) * r); } }
  const MANGO = ['mango1', 'mango2', 'mango3', 'mango4'];
  for (let i = 0; i < 2600; i++) { const x = (rnd() * 2 - 1) * (REXT - 4), z = (rnd() * 2 - 1) * (REXT - 4), q = cellOf(x, z); if (q < 0 || F.edge[q] < .6) continue; const w = water(x, z); if (w < 1 || farm[q] || F.dirt[q] > .3 || busy(x, z, 2)) continue; const fo = F.forest[q], hl = F.hill[q], r = rnd();
    if (hl > .5) { if (r < .35) sprite(r < .12 ? 'rock1' : 'bush' + (1 + (i & 1)), x, z); else if (r < .55) sprite(MANGO[i & 3], x, z); continue; }
    if (fo > .5) { if (r < .7) sprite(r < .5 ? MANGO[i & 3] : r < .6 ? 'banyan' : 'bush1', x, z); continue; }
    if (w < 5 && r < .22) { sprite(rnd() < .5 ? 'palm1' : 'palm2', x, z); continue; }
    if (r < .07) sprite(r < .03 ? 'bush2' : MANGO[i & 3], x, z); }
  const scenery = U.slice();
  const FC0 = RK(...BKM(E0, N0)), FH = EXT * KF / 45 + .6; for (const u of scenery) u.inField = Math.abs(u.x - FC0[0]) < FH && Math.abs(u.z - FC0[1]) < FH;
  const api = { fieldA: 1, allA: 1 };
  for (const u of scenery) draw(u);

  /* ---- fog ---- */
  const stampAt = (x, z, r) => {
    const [u, v] = [x + REXT, z + REXT]; const gr = exg.createRadialGradient(u, v, r * .55, u, v, r); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); exg.fillStyle = gr; exg.beginPath(); exg.arc(u, v, r, 0, 7); exg.fill();
    const i0 = Math.max(0, Math.floor(u - r)), i1 = Math.min(RLN - 1, Math.ceil(u + r)), j0 = Math.max(0, Math.floor(v - r)), j1 = Math.min(RLN - 1, Math.ceil(v + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i + .5 - u, j + .5 - v), k = d < r * .55 ? 1 : d > r ? 0 : 1 - (d - r * .55) / (r * .45), q = j * RLN + i; if (k > EX[q]) EX[q] = k; }
  };
  const exAt = (x, z) => { const q = cellOf(x, z); return q < 0 ? 0 : EX[q]; };
  function resetFog(k) {
    exg.clearRect(0, 0, RLN, RLN); EX.fill(0);
    const [px, pz] = RK(...FP.plassey); stampAt(px, pz, 30);
    for (let s = 0; s <= k; s++) for (const [E, N, r] of FSTEPS[s].reveal || []) stampAt(...RK(E, N), r);
    for (let s = 0; s < k; s++) for (const a of FSTEPS[s].actors || []) { if (!a.vision) continue; const pts = a.path ? densify(a.path) : [RK(...a.at)]; for (const p of pts) stampAt(p[0] + (a.latV ? a.latV[0] : 0), p[1], a.vision); }
    if (k >= FSTEPS.length - 1) { /* the notes step shows everything seen so far */ }
  }
  const densify = (path) => { const pts = path.map(p => RK(...p)), o = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let t = 1; t <= n; t++) o.push([lerp(a[0], b[0], t / n), lerp(a[1], b[1], t / n)]); } return o; };
  let vis = [];
  function drawFog() {
    fg.globalCompositeOperation = 'source-over'; fg.globalAlpha = 1; fg.clearRect(0, 0, RLN, RLN); fg.fillStyle = '#0d0b08'; fg.fillRect(0, 0, RLN, RLN);
    fg.globalCompositeOperation = 'destination-out'; fg.globalAlpha = .6; fg.drawImage(exCv, 0, 0); fg.globalAlpha = 1;
    for (const [x, z, r] of vis) { const u = x + REXT, v = z + REXT, gr = fg.createRadialGradient(u, v, r * .5, u, v, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); fg.fillStyle = gr; fg.beginPath(); fg.arc(u, v, r, 0, 7); fg.fill(); }
    fg.globalCompositeOperation = 'source-over'; fogSrc.update();
  }

  /* ---- Siraj's trail: dots behind his party, with a flag where each stage ended ---- */
  let trailOld = [], trailLive = [], flags = [];
  const flagG = (x, z) => { const g2 = new PIXI.Graphics(), p = ISO(x, z, heightF(x, z)); g2.moveTo(0, 0).lineTo(0, -46).stroke({ width: 2.4, color: 0x2a1e10 }); g2.poly([0, -46, 22, -39, 0, -31]).fill({ color: 0xe0a020 }).stroke({ width: 1.4, color: 0x2a1e10 }); g2.ellipse(0, 0, 5, 2.5).fill({ color: 0x2a1e10, alpha: .5 }); g2.position.set(p[0], p[1]); g2.zIndex = p[1]; units.addChild(g2); flags.push(g2); };
  function trailBase(k) {
    for (const f of flags) f.destroy(); flags = []; trailOld = [];
    const start = RK(...BKM(1.1, 3.0)); flagG(...start);
    for (let s = 0; s < k; s++) { const St = FSTEPS[s]; for (const a of St.actors || []) if (a.trail) { const pts = densify(a.path); trailOld.push(pts); const e = pts[pts.length - 1]; flagG(e[0], e[1]); } if (St.trailAfter) trailOld.push(densify(St.trailAfter)); }
    trailLive = []; drawTrail();
  }
  function drawTrail() {
    trailG.clear(); const lines = [...trailOld, trailLive];
    for (const pts of lines) { let acc = 1e9; for (let i = 0; i < pts.length; i++) { if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc < 1.7) continue; acc = 0; const u = (pts[i][0] + REXT) * RPXM, v = (pts[i][1] + REXT) * RPXM; trailG.circle(u, v, .55 * RPXM).fill({ color: 0x241a0c, alpha: .55 }); trailG.circle(u, v, .36 * RPXM).fill({ color: 0xf0c040, alpha: .95 }); } }
  }

  /* ---- actors ---- */
  let actors = [], fireAt = null, fireG = null, smoke = [], tStep = 0, curK = -1, arrowsList = null;
  const pathLen = pts => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return L; };
  const along = (a, s) => { const P2 = a.pts, L = a.L; if (s <= 0) { const dx = P2[1][0] - P2[0][0], dz = P2[1][1] - P2[0][1], l = Math.hypot(dx, dz) || 1; return [P2[0][0] + dx / l * s, P2[0][1] + dz / l * s, dx, dz]; } let i = 1; while (i < L.length - 1 && L[i] < s) i++; const t = clamp((s - L[i - 1]) / (L[i] - L[i - 1] || 1), 0, 1); return [lerp(P2[i - 1][0], P2[i][0], t), lerp(P2[i - 1][1], P2[i][1], t), P2[i][0] - P2[i - 1][0], P2[i][1] - P2[i - 1][1]]; };
  const torches = [];
  function enter(k) {
    for (const a of actors) { a.u.sp.destroy(); a.u.sh.destroy(); const i = U.indexOf(a.u); if (i >= 0) U.splice(i, 1); }
    for (const t of torches) t.destroy(); torches.length = 0;
    for (const s of smoke) s.s.destroy(); smoke = [];
    actors = []; curK = k; tStep = 0; const St = FSTEPS[k];
    resetFog(k); trailBase(k);
    for (const d of St.actors || []) {
      const a = Object.assign({ gap: 0, lat: 0, delay: 0, speed: 1 }, d);
      if (d.path) { a.pts = d.path.map(p => RK(...p)); a.L = pathLen(a.pts); } else a.pos = RK(...d.at);
      const p0 = a.pts ? along(a, -a.gap) : [...a.pos, 0, 0];
      const water0 = ['boat', 'boatq', 'barge'].includes(a.type);
      a.u = sprite(a.type, p0[0], p0[1], { actor: 1, fps: a.type === 'jcav' ? 12 : a.type === 'ele' ? 6 : 9 });
      if (!a.u) continue; a.u.h = water0 ? 0 : heightF(p0[0], p0[1]);
      if (d.face) { const f = RK(...d.face); a.u.dir = dirOf(f[0] - p0[0], f[1] - p0[1]); } else if (a.pts) a.u.dir = dirOf(p0[2], p0[3]);
      if (d.torch) { const s = new PIXI.Sprite(glowTex); s.anchor.set(.5); s.blendMode = 'add'; s.alpha = 0; glowL.addChild(s); torches.push(s); a.torch = s; }
      actors.push(a);
    }
    fireAt = St.fire ? RK(...St.fire) : null;
    if (fireG) { fireG.destroy(); fireG = null; } if (fireAt) { fireG = new PIXI.Sprite(glowTex); fireG.anchor.set(.5); fireG.blendMode = 'add'; const p = ISO(fireAt[0], fireAt[1], heightF(...fireAt)); fireG.position.set(p[0], p[1] - 4); glowL.addChild(fireG); }
    arrowsList = St.arrows || null;
    step(0); drawFog(); exT = 0;
  }
  let exT = 0, fogT = 0, trailDirty = false;
  function step(dt) {
    tStep += dt; vis = [[...RK(...FP.plassey), 18], ...(FSTEPS[curK].reveal || []).map(([E, N, r]) => [...RK(E, N), r])];
    for (const a of actors) {
      const u = a.u; u.t += dt;
      if (a.pts) {
        const s = (tStep - a.delay) * a.speed, end = a.L[a.L.length - 1] - a.gap, cur = Math.min(s - a.gap, end), moving = s > 0 && s - a.gap < end;
        const p = along(a, cur), l = Math.hypot(p[2], p[3]) || 1, nx = -p[3] / l, nz = p[2] / l;
        u.x = p[0] + nx * a.lat; u.z = p[1] + nz * a.lat;
        if (!['boat', 'boatq', 'barge'].includes(a.type)) u.h = heightF(u.x, u.z);
        const mv = a.type === 'jcav' ? 'gallop' : 'walk';
        if (moving) { u.dir = dirOf(p[2], p[3]); if (u.anim !== mv) { u.anim = u.m.anims[mv] ? mv : 'idle'; } }
        else { if (u.anim !== 'idle') { u.anim = 'idle'; u.t = 0; } if (a.face) { const f = RK(...a.face); u.dir = dirOf(f[0] - u.x, f[1] - u.z); } }
        u.alpha = cur < -2 ? 0 : clamp((cur + 2) / 3, 0, 1);
      }
      if (a.vision && u.alpha > .5) vis.push([u.x, u.z, a.vision]);
      if (a.torch) { const p = ISO(u.x, u.z, u.h + 2.4); a.torch.position.set(p[0], p[1]); }
      if (a.trail && u.alpha > .5 && u.anim !== 'idle') { const l = trailLive[trailLive.length - 1]; if (!l || Math.hypot(l[0] - u.x, l[1] - u.z) > .8) { trailLive.push([u.x, u.z]); trailDirty = true; } }
    }
  }
  function tick(dt, clock, night) {
    step(dt);
    exT -= dt; if (exT <= 0) { exT = .1; for (const v of vis) stampAt(v[0], v[1], v[2]); for (const u of scenery) { const e = sstep(.08, .5, exAt(u.x, u.z)); if (Math.abs(e - u.ex) > .01) { u.ex = lerp(u.ex, e, .5); } } }
    fogT -= dt; if (fogT <= 0) { fogT = .1; drawFog(); if (trailDirty) { trailDirty = false; drawTrail(); } }
    for (const u of U) { if (!u.actor && u.ex < .01 && !u.sp.visible) continue; draw(u); }
    trailG.alpha = fieldG.alpha = api.allA; for (const f of flags) f.alpha = api.allA * api.fieldA;
    for (const t of torches) { t.alpha = night * (.8 + .2 * Math.sin(clock * 9 + t.x)); t.scale.set(.75); }
    if (fireG) { fireG.alpha = .55 + .3 * night + .15 * Math.sin(clock * 7); fireG.scale.set(.55 + .05 * Math.sin(clock * 5)); if (!RM && mr() < dt * 3) { const s = new PIXI.Sprite(smokeTex); s.anchor.set(.5); s.position.copyFrom(fireG.position); s.alpha = 0; fxL.addChild(s); smoke.push({ s, age: 0, life: 3 + mr() }); } }
    for (let i = smoke.length - 1; i >= 0; i--) { const p = smoke[i]; p.age += dt; const k = p.age / p.life; if (k >= 1) { p.s.destroy(); smoke.splice(i, 1); continue; } p.s.y -= 9 * dt; p.s.x += 4 * dt; p.s.scale.set(.12 + .35 * k); p.s.alpha = .5 * Math.min(1, p.age * 4) * (1 - k); }
    for (const gl of glints) { gl.t += dt; if (gl.t > gl.life) { gl.t = 0; gl.respawn(); } const k = gl.t / gl.life; gl.z += dt * .3; gl.s.position.set((gl.x + REXT) * RPXM, (gl.z + REXT) * RPXM); gl.s.scale.set(gl.sc * 1.2, gl.sc * .75); gl.s.alpha = (RM ? .3 : Math.sin(k * Math.PI) ** 2 * .5) * sstep(.3, .7, exAt(gl.x, gl.z)); }
  }
  function drawArrows(k) {
    arrowsG.clear(); if (!arrowsList) return;
    for (const a of arrowsList) {
      const side = a[a.length - 1], pts = cr(a.slice(0, -1).map(p => RK(...p)), 10).map(p => [(p[0] + REXT) * RPXM, (p[1] + REXT) * RPXM]);
      let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
      let lim = L * k, acc = 0; const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { if (acc + seg[i - 1] >= lim) { const t = (lim - acc) / seg[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)]); break; } out.push(pts[i]); acc += seg[i - 1]; }
      if (out.length < 2) continue; const col = env.COL[side];
      arrowsG.moveTo(...out[0]); for (let i = 1; i < out.length; i++) arrowsG.lineTo(...out[i]); arrowsG.stroke({ width: 28, color: 0x120e08, alpha: .32, cap: 'round', join: 'round' });
      arrowsG.moveTo(...out[0]); for (let i = 1; i < out.length; i++) arrowsG.lineTo(...out[i]); arrowsG.stroke({ width: 17, color: col, alpha: .8, cap: 'round', join: 'round' });
      const e = out[out.length - 1], b = out[out.length - 2], dx = e[0] - b[0], dz = e[1] - b[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, hs = 46;
      arrowsG.poly([e[0] + ux * hs * .6, e[1] + uz * hs * .6, e[0] - ux * hs * .5 - uz * hs * .55, e[1] - uz * hs * .5 + ux * hs * .55, e[0] - ux * hs * .5 + uz * hs * .55, e[1] - uz * hs * .5 - ux * hs * .55]).fill({ color: col, alpha: .92 });
    }
  }
  /* ---- minimap ---- */
  let mbase = null;
  const toMini = (x, z, MW, MH) => { const u = (x + REXT) / (2 * REXT), v = (z + REXT) / (2 * REXT); return [(u - v) * MW / 2 + MW / 2, (u + v) * MH / 2]; };
  const fromMini = (px, py, MW, MH) => { const a = (px - MW / 2) / (MW / 2), b = py / (MH / 2); const u = (a + b) / 2, v = (b - a) / 2; return [u * 2 * REXT - REXT, v * 2 * REXT - REXT]; };
  function drawMini(mx, MW, MH) {
    if (!mbase) { mbase = document.createElement('canvas'); mbase.width = MW; mbase.height = MH; const q = mbase.getContext('2d'); q.setTransform(MW / (2 * RTS), MH / (2 * RTS), -MW / (2 * RTS), MH / (2 * RTS), MW / 2, 0); q.drawImage(cv, 0, 0); }
    mx.clearRect(0, 0, MW, MH); mx.drawImage(mbase, 0, 0);
    mx.save(); mx.setTransform(MW / (2 * RLN), MH / (2 * RLN), -MW / (2 * RLN), MH / (2 * RLN), MW / 2, 0); mx.drawImage(fogCv, 0, 0); mx.restore();
    for (const a of actors) { if (a.u.alpha < .3 || a.side === 'T') continue; mx.fillStyle = env.MCOL[a.side] || '#fff'; const p = toMini(a.u.x, a.u.z, MW, MH); mx.fillRect(p[0] - 2, p[1] - 2, 4, 4); }
  }
  /* ---- labels ---- */
  function anchor(atv) { if (typeof atv === 'string') { const a = actors.find(q => q.id === atv.slice(1)); if (!a || a.u.alpha < .3) return null; return [a.u.x, a.u.z, a.u.h + 2.4]; } return [atv[0], atv[1], heightF(atv[0], atv[1])]; }
  const seen = (atv) => typeof atv === 'string' || exAt(atv[0], atv[1]) > .3;
  function follow(id) { const a = actors.find(q => q.id === id); return a ? [a.u.x, a.u.z] : null; }
  const top = new PIXI.Container(); world.addChild(top);
  return Object.assign(api, { world, top, enter, tick, drawArrows, drawMini, toMini, fromMini, anchor, seen, follow });
}

export { KF, RK, BKM, BD, REXT, FSTEPS, makeFlight, heightF };
