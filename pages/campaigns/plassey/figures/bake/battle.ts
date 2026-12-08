/* Bake-time: paints the battlefield and decides where its scenery stands. */
import { projection, type Km, type Pt, fbm, polylineDistance as dist, seeded, smooth, smoothstep as ss, valueNoise } from "@viz/campaign";
import { GroundCanvas, Placements, tile, type Plot } from "@viz/campaign/paint/ground";
import { BANK, EXTENT, GROVE, LODGE, ORIGIN, ROYAL, SCALE, TANK, VILLAGE, ground, height, inCamp, inField, inGrove } from "../battle";

const PPM = 18;
const CELLS = 2;

export function paintBattle() {
  const P = projection(SCALE, ORIGIN);
  const km = (x: number, z: number): Km => P.toKm(x, z);
  const [tankX, tankZ] = P.toM(TANK), [villX, villZ] = P.toM(VILLAGE), [lodgeX, lodgeZ] = P.toM(LODGE);
  const gc = new GroundCanvas(EXTENT, PPM, CELLS);
  const { n } = gc;
  const tiles = {
    grass: tile(3, "#5c7a30", "#86a24a", { clump: 0.14, blades: 1100 }),
    grove: tile(5, "#425a24", "#5b7430", { clump: 0.12, litter: 900 }),
    trample: tile(7, "#857a46", "#a2955a", { pebbles: 260, blades: 300 }),
    dirt: tile(11, "#8b6a40", "#b08b58", { pebbles: 700 }),
    sand: tile(13, "#c4aa74", "#dcc690", { ripple: true, grain: 0.08 }),
    shallow: tile(17, "#4a879c", "#64a1b3", { grain: 0.05 }),
    deep: tile(19, "#2a5a80", "#3a6d93", { grain: 0.04 }),
  };
  const nj = valueNoise(23), nlf = valueNoise(29), nh = valueNoise(31);
  const F = { grove: gc.field(), trample: gc.field(), dirt: gc.field(), sand: gc.field(), shallow: gc.field(), deep: gc.field(), edge: gc.field() };
  const H = gc.field(), farm = new Uint8Array(n * n), water: Pt[] = [];
  const outside = (e: number, e0: number, e1: number) => Math.max(e0 - e, e - e1, 0);

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [x, z] = gc.cellCentre(i, j), q = j * n + i;
      const jit = (fbm(nj, x / 3.5, z / 3.5, 3) - 0.5) * 2.6, jit2 = (fbm(nj, x / 1.6 + 40, z / 1.6, 2) - 0.5) * 1.4;
      const dR = Math.min(dist(ground.river, x, z), Math.hypot(x - tankX, z - tankZ) * 1.7 - 1.5);
      F.deep[q] = ss(3.9, 3.1, dR + jit2 * 0.4);
      F.shallow[q] = ss(5.8, 5.0, dR + jit2 * 0.5);
      F.sand[q] = ss(8.0, 6.9, dR + jit2);
      const dRoad = dist(ground.road, x, z);
      F.dirt[q] = Math.max(
        ss(1.9, 1.2, dRoad + jit2 * 0.4),
        ss(10, 7.5, Math.hypot(x - villX, z - villZ) + jit),
        ss(9.5, 7, Math.hypot(x - lodgeX, z - lodgeZ) + jit),
        ss(2.6, 1.4, dist(ground.trench, x, z) + jit2 * 0.5),
        ss(3.3, 2.2, dist(ground.ditch, x, z) + jit2 * 0.5) * 0.8,
        ss(2.0, 1.1, dist(ground.bank, x, z) + jit2 * 0.4)
      );
      const at = km(x, z), [e, nn] = at;
      F.grove[q] = inGrove(at, 0.03) ? 1 : ss(0.06, 0, Math.hypot(outside(e, -0.28, 0.53), outside(nn, -0.23, 0.2)) + jit * 0.01);
      F.trample[q] = Math.max(
        inCamp(at) ? 1 : ss(0.06, 0, Math.hypot(outside(e, -0.12, 1.62), outside(nn, 1.56, 2.4)) + jit * 0.01),
        inField(at) ? 0.45 + (fbm(nj, x / 7, z / 7, 2) - 0.5) * 0.9 : 0
      );
      F.edge[q] = 1 - ss(EXTENT - 8, EXTENT - 0.8, Math.max(Math.abs(x), Math.abs(z)) + jit * 0.9);
      H[q] = height(x, z) + (fbm(nh, x / 11, z / 11, 3) - 0.5) * 0.8 - ss(8.5, 4.5, dR) + ss(2.0, 1.0, dRoad) * 0.25;
      if (F.shallow[q] > 0.7) water.push([x, z]);
    }
  }

  const plotOK = (x: number, z: number) => {
    for (const [ox, oz] of [[0, 0], [-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]]) {
      const px = x + ox, pz = z + oz, at = km(px, pz);
      if (dist(ground.river, px, pz) < 10.5 || Math.hypot(px - tankX, pz - tankZ) < 8) return false;
      if (dist(ground.road, px, pz) < 2.6 || dist(ground.trench, px, pz) < 5 || dist(ground.bank, px, pz) < 4) return false;
      if (Math.hypot(px - villX, pz - villZ) < 13 || Math.hypot(px - lodgeX, pz - lodgeZ) < 12) return false;
      if (inCamp(at, 0.08) || inGrove(at, 0.08) || inField(at)) return false;
      for (const [[mx, mz], r] of ground.mounds) if (Math.hypot(px - mx, pz - mz) < r + 1.5) return false;
      if (Math.max(Math.abs(px), Math.abs(pz)) > EXTENT - 3) return false;
    }
    return true;
  };
  const plots: Plot[] = [];
  let rnd = seeded(41);
  for (let gx = -EXTENT; gx < EXTENT; gx += 9) {
    for (let gz = -EXTENT; gz < EXTENT; gz += 9) {
      if (!plotOK(gx + 4.5, gz + 4.5)) continue;
      const r = rnd();
      plots.push([gx + 0.55, gz + 0.55, 7.9, r < 0.36 ? "young" : r < 0.62 ? "flooded" : r < 0.84 ? "ripe" : "stubble", rnd() < 0.5]);
    }
  }
  for (const [x0, z0, w] of plots) {
    for (let z = z0; z < z0 + w; z += 0.5) for (let x = x0; x < x0 + w; x += 0.5) {
      const q = gc.cell(x, z);
      if (q >= 0) farm[q] = 1;
    }
  }

  gc.fill(tiles.grass);
  gc.layer(F.grove, tiles.grove);
  gc.layer(F.trample, tiles.trample);
  gc.layer(F.dirt, tiles.dirt);
  gc.plots(plots, rnd, { furrow: 2.4, spacing: 9, floodGlints: true, dashes: (k) => k === "flooded" || k === "stubble" });
  gc.layer(F.sand, tiles.sand);
  gc.layer(F.shallow, tiles.shallow);
  gc.layer(F.deep, tiles.deep);
  gc.foam(ground.river, (r) => 5.25 + (r() - 0.5) * 0.5, seeded(77), 0.25, [8, 11], 2.5, 0.32);
  gc.hillshade(H, nlf, 18, 2.4, 0.6);
  gc.earthwork(ground.trench, 3.0, seeded(61), P.toM(GROVE));
  gc.earthwork(smooth(BANK.map(P.toM), 8), 2.2, seeded(61));
  rnd = seeded(91);
  const isFarm = (q: number) => farm[q] === 1;
  gc.grass(36000, rnd, 1, (q) => !isFarm(q) && F.dirt[q] <= 0.3 && F.sand[q] <= 0.3 && F.trample[q] <= 0.5, () => (rnd() < 0.55 ? "rgba(42,66,18,.7)" : "rgba(150,175,80,.6)"));
  gc.flowers(1500, rnd, 1.3, (q) => !isFarm(q) && F.dirt[q] <= 0.3 && F.sand[q] <= 0.3 && F.grove[q] <= 0.5 && F.trample[q] <= 0.4);
  gc.clip(F.edge);
  gc.done();

  /* ---- scenery ---- */
  const out = new Placements();
  const put = (type: string, at: Km) => out.add(type, P.toM(at));
  const mango = ["mango1", "mango2", "mango3", "mango4"];
  rnd = seeded(3);
  for (let e = -0.24; e <= 0.5; e += 0.052) {
    for (let nn = -0.19; nn <= 0.0; nn += 0.052) {
      const at: Km = [e + (rnd() - 0.5) * 0.022, nn + (rnd() - 0.5) * 0.022];
      put(mango[Math.floor(rnd() * 4)], at);
    }
  }
  put("lodge", LODGE);
  for (const at of [[-0.6, 0.5], [-0.56, 0.24], [-0.38, 0.5], [-0.66, 0.36], [-0.36, 0.22], [-0.5, 0.56]] as Km[]) put("palash", at);
  ([[0.05, -0.66], [0.2, -0.62], [0.28, -0.76], [0.1, -0.82], [0.0, -0.76], [0.22, -0.86]] as Km[]).forEach((at, i) => put(i % 2 ? "hut2" : "hut1", at));
  for (const at of [[0.14, -0.71], [0.32, -0.66]] as Km[]) put("hay", at);
  for (const at of [[-0.04, -0.6], [0.38, -0.8]] as Km[]) put("banyan", at);
  for (const at of [[0.33, -0.58], [-0.06, -0.86]] as Km[]) put("bamboo", at);
  for (const at of [[0.26, -0.54], [0.06, -0.94], [-0.75, -0.2], [-0.8, 0.85], [-0.62, 1.15], [-0.7, -0.6], [-0.25, 1.6]] as Km[]) {
    put(Math.round((at[0] + at[1]) * 10) % 2 ? "palm1" : "palm2", at);
  }
  const [royalX, royalZ] = P.toM(ROYAL);
  rnd = seeded(17);
  for (let i = 0; i < 70; i++) {
    const at: Km = [-0.1 + rnd() * 1.75, 1.62 + rnd() * 0.72];
    const [x, z] = P.toM(at);
    if (Math.hypot(x - royalX, z - royalZ) < 6) continue;
    put("tent", at);
  }
  put("royal", ROYAL);
  rnd = seeded(29);
  const field = (f: Float32Array, x: number, z: number) => {
    const q = gc.cell(x, z);
    return q < 0 ? 0 : f[q];
  };
  for (let i = 0; i < 260; i++) {
    const x = -EXTENT + 6 + rnd() * (EXTENT * 2 - 12), z = -EXTENT + 6 + rnd() * (EXTENT * 2 - 12);
    const q = gc.cell(x, z), at = km(x, z);
    if (q < 0 || farm[q] || field(F.sand, x, z) > 0.2 || field(F.dirt, x, z) > 0.3 || field(F.grove, x, z) > 0.2 || field(F.trample, x, z) > 0.3 || inCamp(at, 0.1) || inField(at)) continue;
    const r = rnd();
    const type = r < 0.4 ? (rnd() < 0.5 ? "bush1" : "bush2") : r < 0.55 ? "rock1" : r < 0.8 ? mango[i % 4] : r < 0.9 ? "banyan" : rnd() < 0.5 ? "palm1" : "palm2";
    out.add(type, [x, z]);
  }
  for (const [x0, z0, w] of plots) {
    if (rnd() >= 0.3) continue;
    const type = rnd() < 0.5 ? "bush1" : "bush2";
    const x = x0 - 0.5 + (rnd() < 0.5 ? 0 : w + 1);
    out.add(type, [x, z0 + rnd() * w]);
  }

  return { canvas: gc.canvas, json: out.toJSON(EXTENT, PPM, water) };
}
