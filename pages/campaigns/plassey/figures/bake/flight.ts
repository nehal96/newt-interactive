/* Bake-time: paints the river country and decides where its towns, villages and woods stand. */
import { projection, type Km, type Pt, fbm, polylineDistance as dist, seeded, smooth, smoothstep as ss, valueNoise } from "@viz/campaign";
import { GroundCanvas, Placements, distanceField, tile, type Plot } from "@viz/campaign/paint/ground";
import { BHAGIRATHI, EXTENT, GANGES, ORIGIN, PLACES, ROADS, SCALE, fromBattle, height } from "../flight";

const PPM = 8;
const CELLS = 1;
/** Deep, shallow and sand half-widths in metres. */
const GANGES_W = [5.0, 6.8, 9.0];
const BHAG_W = [2.2, 3.4, 4.9];

export function paintFlight() {
  const P = projection(SCALE, ORIGIN);
  const M = P.toM;
  const gc = new GroundCanvas(EXTENT, PPM, CELLS);
  const { n } = gc;
  const ganges = smooth(GANGES.map(M), 6), bhag = smooth(BHAGIRATHI.map(M), 6);
  const roads = ROADS.map((r, i) => smooth(r.map(M), i === 0 || i === 1 ? 8 : 6));
  const dG = distanceField(gc, ganges, 16), dB = distanceField(gc, bhag, 12), dRd = new Float32Array(n * n).fill(6);
  for (const r of roads) {
    const d = distanceField(gc, r, 6);
    for (let q = 0; q < d.length; q++) if (d[q] < dRd[q]) dRd[q] = d[q];
  }
  const water = (x: number, z: number) => {
    const q = gc.cell(x, z);
    return q < 0 ? 0 : Math.min(dG[q] - GANGES_W[2], dB[q] - BHAG_W[2]);
  };
  const nearRoad = (x: number, z: number, d: number) => roads.some((r) => dist(r, x, z) < d);
  const towns: [Pt, number][] = [[M([7.5, 0.5]), 21], [M([-49.5, 98.5]), 9], [M([14.5, 9.6]), 7], [M(fromBattle([0.5, 0.7])), 9], [M([-9.6, -1.2]), 9]];

  let rnd = seeded(501);
  const villages: Pt[] = [];
  for (let k = 0; k < 400 && villages.length < 22; k++) {
    const x = (rnd() * 2 - 1) * (EXTENT - 22), z = (rnd() * 2 - 1) * (EXTENT - 22);
    if (water(x, z) < 9 || height(x, z) > 1.2) continue;
    if (towns.some(([p, r]) => Math.hypot(x - p[0], z - p[1]) < r + 14) || villages.some((v) => Math.hypot(x - v[0], z - v[1]) < 30)) continue;
    if (nearRoad(x, z, 6)) continue;
    villages.push([x, z]);
  }
  const story = [M(PLACES.landing), M(PLACES.hut), M(PLACES.camp), M([0.6, -1.3]), M([-34.4, 94.6])];
  const busy = (x: number, z: number, m = 0) =>
    story.some((p) => Math.hypot(x - p[0], z - p[1]) < 7 + m) || towns.some(([p, r]) => Math.hypot(x - p[0], z - p[1]) < r + m);

  const tiles = {
    grass: tile(3, "#5c7a30", "#86a24a", { clump: 0.14, blades: 900 }),
    forest: tile(5, "#3a5220", "#50692a", { clump: 0.16, litter: 700 }),
    hill: tile(37, "#7a6a40", "#9a8858", { pebbles: 900 }),
    dirt: tile(11, "#8b6a40", "#b08b58", { pebbles: 700 }),
    sand: tile(13, "#c4aa74", "#dcc690", { ripple: true, grain: 0.08 }),
    shallow: tile(17, "#4a879c", "#64a1b3", { grain: 0.05 }),
    deep: tile(19, "#2a5a80", "#3a6d93", { grain: 0.04 }),
  };
  const nj = valueNoise(123), nf = valueNoise(129), nlf = valueNoise(131);
  const F = { forest: gc.field(), hill: gc.field(), dirt: gc.field(), sand: gc.field(), shallow: gc.field(), deep: gc.field(), edge: gc.field() };
  const H = gc.field(), farm = new Uint8Array(n * n), wet: Pt[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [x, z] = gc.cellCentre(i, j), q = j * n + i;
      const jit = (fbm(nj, x / 5, z / 5, 3) - 0.5) * 2.4, jit2 = (fbm(nj, x / 2 + 40, z / 2, 2) - 0.5) * 1.2;
      const g1 = dG[q] + jit2 * 0.5, b1 = dB[q] + jit2 * 0.35;
      F.deep[q] = Math.max(ss(GANGES_W[0] + 0.6, GANGES_W[0] - 0.2, g1), ss(BHAG_W[0] + 0.5, BHAG_W[0] - 0.2, b1));
      F.shallow[q] = Math.max(ss(GANGES_W[1] + 0.6, GANGES_W[1] - 0.2, g1), ss(BHAG_W[1] + 0.5, BHAG_W[1] - 0.2, b1));
      F.sand[q] = Math.max(ss(GANGES_W[2] + 0.9, GANGES_W[2] - 0.4, dG[q] + jit), ss(BHAG_W[2] + 0.7, BHAG_W[2] - 0.3, dB[q] + jit * 0.6));
      const hh = height(x, z);
      F.hill[q] = ss(1.2, 3.2, hh + jit * 0.5);
      F.forest[q] = Math.max(ss(0.4, 1.6, hh + jit * 0.4) * (1 - F.hill[q] * 0.6), ss(0.62, 0.7, fbm(nf, x / 26, z / 26, 3) + jit * 0.02) * (1 - F.sand[q]));
      let dirt = ss(1.5, 0.8, dRd[q] + jit2 * 0.3);
      for (const [p, r] of towns) dirt = Math.max(dirt, ss(r + 1, r - 2.5, Math.hypot(x - p[0], z - p[1]) + jit));
      for (const v of villages) dirt = Math.max(dirt, ss(8, 5.5, Math.hypot(x - v[0], z - v[1]) + jit));
      F.dirt[q] = dirt;
      F.edge[q] = 1 - ss(EXTENT - 12, EXTENT - 1, Math.max(Math.abs(x), Math.abs(z)) + jit * 1.2);
      H[q] = hh + (fbm(nlf, x / 14, z / 14, 3) - 0.5) * 0.9 - ss(GANGES_W[2] + 2, GANGES_W[0], dG[q]) * 1.2 - ss(BHAG_W[2] + 1.5, BHAG_W[0], dB[q]) * 0.8;
      if (F.shallow[q] > 0.7 && (i + j) % 2 === 0) wet.push([x, z]);
    }
  }

  const plots: Plot[] = [];
  rnd = seeded(541);
  const plotOK = (x: number, z: number) => {
    const q = gc.cell(x, z);
    if (q < 0 || F.edge[q] < 1) return false;
    return water(x, z) > 1.5 && F.hill[q] < 0.05 && F.forest[q] < 0.2 && F.dirt[q] < 0.1 && height(x, z) < 0.5 && !busy(x, z, 2);
  };
  for (let gx = -EXTENT; gx < EXTENT; gx += 9) {
    for (let gz = -EXTENT; gz < EXTENT; gz += 9) {
      const cx = gx + 4.5, cz = gz + 4.5;
      if (fbm(nf, cx / 40 + 7, cz / 40, 2) < 0.47) continue;
      if (![[0, 0], [-4, -4], [4, -4], [-4, 4], [4, 4]].every(([a, b]) => plotOK(cx + a, cz + b))) continue;
      const r = rnd();
      plots.push([gx + 0.55, gz + 0.55, 7.9, r < 0.38 ? "young" : r < 0.6 ? "flooded" : r < 0.84 ? "ripe" : "stubble", rnd() < 0.5]);
    }
  }
  for (const [x0, z0, w] of plots) {
    for (let z = z0; z < z0 + w; z += 1) for (let x = x0; x < x0 + w; x += 1) {
      const q = gc.cell(x, z);
      if (q >= 0) farm[q] = 1;
    }
  }

  gc.fill(tiles.grass);
  gc.layer(F.forest, tiles.forest);
  gc.layer(F.hill, tiles.hill);
  gc.layer(F.dirt, tiles.dirt);
  gc.plots(plots, rnd, { furrow: 1.6, spacing: 6, floodGlints: false, dashes: (k) => k === "flooded" || k === "stubble" });
  gc.layer(F.sand, tiles.sand);
  gc.layer(F.shallow, tiles.shallow);
  gc.layer(F.deep, tiles.deep);
  const foam = seeded(177);
  gc.foam(ganges, () => GANGES_W[1] - 0.3, foam, 0.3, [6, 8], 1.8, 0.3);
  gc.foam(bhag, () => BHAG_W[1] - 0.2, foam, 0.3, [6, 8], 1.8, 0.3);
  gc.hillshade(H, nlf, 20, 2.6, 0.62);
  rnd = seeded(191);
  const open = (q: number) => !farm[q] && F.dirt[q] <= 0.3 && F.sand[q] <= 0.3;
  gc.grass(52000, rnd, 0.75, (q) => open(q) && F.hill[q] <= 0.6, (q) =>
    F.forest[q] > 0.5
      ? rnd() < 0.5 ? "rgba(24,40,10,.6)" : "rgba(90,120,50,.5)"
      : rnd() < 0.55 ? "rgba(42,66,18,.65)" : "rgba(150,175,80,.55)"
  );
  gc.flowers(2600, rnd, 1, (q) => open(q) && F.forest[q] <= 0.5 && F.hill[q] <= 0.3);
  gc.clip(F.edge);
  gc.done();

  /* ---- scenery ---- */
  const out = new Placements();
  const put = (type: string, at: Km, dir = 0) => out.add(type, M(at), dir);
  put("palace", PLACES.palace);
  put("mosque", PLACES.mosque);
  put("tombs", PLACES.khushbagh);
  put("lodge", PLACES.lodge);
  const houses = ["house1", "house2", "house3"];
  rnd = seeded(611);
  {
    const [cx, cz] = M([7.5, 0.5]), pal = M(PLACES.palace), mos = M(PLACES.mosque);
    const clear = (x: number, z: number) =>
      !(Math.abs(x - pal[0]) < 11 && z > pal[1] - 8.5 && z < pal[1] + 10) &&
      !(Math.abs(x - mos[0]) < 12 && z > mos[1] - 8 && z < mos[1] + 12.5) &&
      water(x, z) > 2.5 &&
      !nearRoad(x, z, 4);
    let k = 0;
    for (let gx = -24; gx <= 24; gx += 7.6) {
      for (let gz = -24; gz <= 24; gz += 7.4) {
        const x = cx + gx + (rnd() - 0.5) * 1.4, z = cz + gz + (rnd() - 0.5) * 1.4;
        if (Math.hypot(gx, gz) > 22 || !clear(x, z)) continue;
        out.add(houses[k++ % 3], [x, z]);
      }
    }
  }
  ([[-47.6, 95.2], [-50.4, 96.2], [-48.4, 99.4], [-51.4, 100], [-49.2, 102.6], [-46.8, 101.6]] as Km[]).forEach((at, i) => put(houses[(i + 1) % 3], at));
  for (const at of [[13.2, 8.8], [16, 8.6], [15, 6.6], [17.2, 10.4], [12.6, 6.8]] as Km[]) put(rnd() < 0.5 ? "hut1" : "hut2", at);
  for (const at of [[0.2, 1.8], [0.7, 2.2], [1.2, 1.75], [1.6, 2.25]] as Km[]) put("tent", fromBattle(at));
  const [he, hn] = PLACES.hut;
  put("hut1", PLACES.hut);
  put("palm1", [he + 1.6, hn + 1.2]);
  put("bamboo", [he + 1.4, hn - 1.6]);
  const mango = ["mango1", "mango2", "mango3", "mango4"];
  for (const at of [[-0.1, -0.1], [0.45, -0.15], [0.2, 0.05], [-0.3, -0.5], [0.8, -0.4]] as Km[]) put(mango[Math.floor(rnd() * 4)], fromBattle(at));
  for (const at of [[-12, -4.6], [-12.6, 2.2], [-7.4, 3.4], [-6.6, -5.8]] as Km[]) put(rnd() < 0.5 ? "palm1" : "palm2", at);
  for (const [e, nn, dir] of [[12.4, 14.4, 2], [15.8, 13.8, 6], [-3.8, 4.6, 0], [-44.4, 96.2, 2]]) put("barge", [e, nn], dir);
  for (const [vx, vz] of villages) {
    const huts = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < huts; i++) {
      const a = rnd() * 6.28, r = 2.2 + rnd() * 3.2;
      out.add(rnd() < 0.5 ? "hut1" : "hut2", [vx + Math.cos(a) * r, vz + Math.sin(a) * r]);
    }
    out.add("hay", [vx + 3.5, vz - 2]);
    out.add(rnd() < 0.5 ? "banyan" : "bamboo", [vx - 5, vz + 3.5]);
    for (let i = 0; i < 4; i++) {
      const a = rnd() * 6.28, r = 8 + rnd() * 4;
      out.add(["mango1", "mango2", "palm1", "palm2"][i], [vx + Math.cos(a) * r, vz + Math.sin(a) * r]);
    }
  }
  for (let i = 0; i < 2600; i++) {
    const x = (rnd() * 2 - 1) * (EXTENT - 4), z = (rnd() * 2 - 1) * (EXTENT - 4), q = gc.cell(x, z);
    if (q < 0 || F.edge[q] < 0.6) continue;
    const w = water(x, z);
    if (w < 1 || farm[q] || F.dirt[q] > 0.3 || busy(x, z, 2)) continue;
    const forest = F.forest[q], hill = F.hill[q], r = rnd();
    if (hill > 0.5) {
      if (r < 0.35) out.add(r < 0.12 ? "rock1" : `bush${1 + (i & 1)}`, [x, z]);
      else if (r < 0.55) out.add(mango[i & 3], [x, z]);
      continue;
    }
    if (forest > 0.5) {
      if (r < 0.7) out.add(r < 0.5 ? mango[i & 3] : r < 0.6 ? "banyan" : "bush1", [x, z]);
      continue;
    }
    if (w < 5 && r < 0.22) {
      out.add(rnd() < 0.5 ? "palm1" : "palm2", [x, z]);
      continue;
    }
    if (r < 0.07) out.add(r < 0.03 ? "bush2" : mango[i & 3], [x, z]);
  }

  return { canvas: gc.canvas, json: out.toJSON(EXTENT, PPM, wet) };
}
