/* The battle: Plassey's geography from the book, the two armies, and the staging of the nine battle steps. */
import { projection, smooth, type CampaignMap, type Formation, type Km, type Stage, polylineDistance, seeded } from "@viz/campaign";

/** Metres of diorama per km. */
export const SCALE = 45;
export const ORIGIN: Km = [0.6, 0.7];
export const EXTENT = 90;
const P = projection(SCALE, ORIGIN);
const m = (pts: readonly Km[]) => pts.map(P.toM);

export const RIVER: Km[] = [[-0.55, -3.4], [-0.5, -2.4], [-0.35, -1.4], [-0.3, -0.6], [-0.5, -0.15], [-0.82, 0.1], [-1.0, 0.42], [-0.92, 0.75], [-0.62, 0.92], [-0.38, 1.25], [-0.42, 1.9], [-0.55, 2.7], [-0.7, 3.5]];
export const LODGE: Km = [-0.47, 0.36];
export const ROYAL: Km = [0.8, 2.05];
export const TANK: Km = [0.16, 0.84];
export const VILLAGE: Km = [0.15, -0.72];
/** The grove's centre: what the Nawab's army faces. */
export const GROVE: Km = [0.12, -0.04];
export const BANK: Km[] = [[-0.28, 0.22], [0.15, 0.23], [0.53, 0.21], [0.56, -0.22]];
export const TRENCH: Km[] = [[-0.27, 1.38], [0.2, 1.44], [0.7, 1.47], [1.3, 1.32], [1.78, 0.92]];
export const ROAD: Km[] = [[-0.42, 0.26], [-0.3, -0.25], [-0.05, -0.58], [0.15, -0.72], [0.6, -0.95], [1.3, -1.05], [2.2, -1.35]];

/** In metres: the curves the painter and the height field share. */
export const ground = (() => {
  const trench = smooth(m(TRENCH), 8);
  return {
    river: smooth(m(RIVER), 18),
    trench,
    ditch: trench.map(([x, z]) => [x + 1.9, z + 1.9] as [number, number]),
    bank: m(BANK),
    road: smooth(m(ROAD), 10),
    /** Centre, radius and height of each raised mound, in metres. */
    mounds: [
      [P.toM([0.04, 0.96]), 4.5, 1.5],
      [P.toM([0.31, 0.99]), 5, 1.7],
      [P.toM(VILLAGE), 11, 1.1],
      [P.toM([-0.55, 0.4]), 10, 0.9],
    ] as const,
  };
})();

export function height(x: number, z: number) {
  let h = 0;
  for (const [[px, pz], r, hh] of ground.mounds) {
    const d = Math.hypot(x - px, z - pz) / r;
    if (d < 1) h += hh * (1 - d * d) ** 1.5;
  }
  return (
    h +
    2.0 * Math.exp(-((polylineDistance(ground.trench, x, z) / 1.35) ** 2)) -
    1.0 * Math.exp(-((polylineDistance(ground.ditch, x, z) / 1.0) ** 2)) +
    1.3 * Math.exp(-((polylineDistance(ground.bank, x, z) / 1.0) ** 2))
  );
}

/** Box tests in km, for where scenery may stand. */
const box = (e0: number, e1: number, n0: number, n1: number) => ([e, n]: Km, margin = 0) =>
  e > e0 - margin && e < e1 + margin && n > n0 - margin && n < n1 + margin;
export const inGrove = box(-0.25, 0.5, -0.2, 0.17);
export const inCamp = box(-0.12, 1.62, 1.56, 2.4);
export const inField = box(-0.35, 2.0, -0.15, 1.62);

/* ---- the armies: blocks in km per step, a step without a key holding the last ---- */

const toward = { C: [0.9, 1.1] as Km, N: GROVE, J: GROVE, F: GROVE };
const shells = { at: [0.15, 0.19] as Km, spread: [0.6, 0.3] as Km };

const gunArc = (() => {
  const camp: Km[] = [], arc: Km[] = [];
  const batteries = [4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 3];
  let i = 0;
  batteries.forEach((n, b) => {
    const a = ((78 - b * (120 / 13)) * Math.PI) / 180;
    const cE = 0.12 + Math.cos(a) * 0.98 * 1.08, cN = -0.04 + Math.sin(a) * 0.98;
    for (let j = 0; j < n; j++) {
      const o = (j - (n - 1) / 2) * 0.07;
      arc.push([cE - Math.sin(a) * o, cN + Math.cos(a) * o]);
      camp.push([-0.05 + (i % 25) * 0.068, 1.66 + Math.floor(i / 25) * 0.06]);
      i++;
    }
  });
  return { camp, arc };
})();

const elephants = (() => {
  const field: Km[] = [[0.48, 1.33], [0.68, 1.32], [0.86, 1.24], [1.42, 0.74], [1.2, 0.78], [1.62, 0.34], [1.52, 0.08], [1.28, -0.36], [1.15, -0.98], [0.88, -0.95]];
  return { field, camp: field.map((_, i): Km => [0.62 + (i % 5) * 0.09, 1.98 + Math.floor(i / 5) * 0.17]) };
})();

export const FORMATIONS: Formation[] = [
  { id: "ce", side: "C", sprite: "euro", count: 6, cols: 3, face: toward.C, keys: { opening: { at: [0.12, -0.02] }, morning: { at: [0.18, 0.3] }, cannonade: { at: [0.18, 0.14] }, charge: { at: [0.18, 0.14], state: "fire" }, collapse: { at: [0.22, 0.14], state: "fire" }, rout: { at: [0.36, 0.86], state: "fire" } } },
  { id: "cg", side: "C", sprite: "euro", count: 2, cols: 2, face: toward.C, keys: { opening: { at: [0.02, 0.0] }, morning: { at: [0.02, 0.3] }, cannonade: { at: [0.03, 0.14] }, charge: { at: [0.03, 0.14], state: "fire" }, collapse: { at: [0.1, 0.76], state: "fire" }, rout: { at: [0.24, 1.2], state: "fire" } } },
  { id: "cs1", side: "C", sprite: "sepoy", count: 11, cols: 6, face: toward.C, keys: { opening: { at: [-0.12, -0.06] }, morning: { at: [-0.18, 0.27] }, cannonade: { at: [-0.16, 0.13] }, charge: { at: [-0.16, 0.13], state: "fire" }, rout: { at: [0.0, 0.96], state: "fire" } } },
  { id: "cs2", side: "C", sprite: "sepoy", count: 7, cols: 4, face: toward.C, keys: { opening: { at: [0.36, -0.06] }, morning: { at: [0.47, 0.27] }, cannonade: { at: [0.43, 0.13] }, charge: { at: [0.43, 0.13], state: "fire" }, rout: { at: [0.72, 0.82], state: "fire" } } },
  { id: "cs3", side: "C", sprite: "sepoy", count: 4, cols: 4, face: toward.C, keys: { opening: { at: [0.24, -0.1] }, morning: { at: [0.32, 0.24] }, cannonade: { at: [0.3, 0.1] }, charge: { at: [0.3, 0.1], state: "fire" }, collapse: { at: [0.24, 0.7], state: "fire" }, rout: { at: [0.4, 1.22], state: "fire" } } },
  { id: "ck", side: "C", sprite: "cgun", count: 6, cols: 6, face: toward.C, keys: { opening: { at: [0.15, -0.13] }, morning: { at: [0.18, 0.37] }, cannonade: { at: [0.18, 0.18] }, charge: { at: [0.18, 0.18], state: "fire" }, rout: { at: [0.26, 0.6] } } },
  { id: "ck2", side: "C", sprite: "cgun", count: 2, cols: 2, face: toward.C, keys: { opening: { at: [0.0, -0.13] }, morning: { at: [0.0, 0.37] }, cannonade: { at: [0.02, 0.18] }, charge: { at: [0.02, 0.18], state: "fire" }, collapse: { at: [0.14, 0.84], state: "fire" }, rout: { at: [0.14, 0.86] } } },
  { id: "fr", side: "F", sprite: "cgun", count: 4, cols: 4, face: toward.F, shellsAt: shells, keys: { opening: { at: [0.05, 1.7] }, morning: { at: [0.16, 0.9] }, cannonade: { at: [0.16, 0.9], state: "fire" }, storm: { at: [0.16, 0.9] }, collapse: { at: [0.32, 1.3] } } },
  { id: "mm", side: "N", sprite: "ninf", count: 100, cols: 12, face: toward.N, falls: { rout: [0, 1] }, keys: { opening: { at: [0.3, 1.92] }, morning: { at: [0.55, 1.04] }, collapse: { at: [0.64, 1.32], disorder: 0.35 }, rout: { at: [0.78, 2.7], state: "rout", disorder: 1 } } },
  { id: "mmc", side: "N", sprite: "ncav", count: 50, cols: 10, face: toward.N, falls: { charge: [0, 1, 2] }, keys: { opening: { at: [0.85, 1.98] }, morning: { at: [0.98, 0.88] }, charge: { at: [0.62, 0.4], state: "charge" }, collapse: { at: [1.05, 1.15], disorder: 0.5 }, rout: { at: [1.25, 2.7], state: "rout", disorder: 1 } } },
  { id: "rd", side: "N", sprite: "ninf", count: 80, cols: 10, face: toward.N, keys: { opening: { at: [1.25, 1.82] }, morning: { at: [1.22, 0.46] }, collapse: { at: [1.3, 0.62], disorder: 0.25 }, rout: { at: [1.9, 2.0], state: "rout", disorder: 1 } } },
  { id: "rdc", side: "N", sprite: "ncav", count: 30, cols: 6, face: toward.N, keys: { opening: { at: [1.55, 1.96] }, morning: { at: [1.58, 0.68] }, collapse: { at: [1.62, 0.75], disorder: 0.2 }, rout: { at: [2.1, 2.05], state: "rout", disorder: 1 } } },
  { id: "yl", side: "N", sprite: "ninf", count: 70, cols: 10, face: toward.N, keys: { opening: { at: [0.6, 2.22] }, morning: { at: [1.28, -0.05] }, collapse: { at: [1.36, 0.06], disorder: 0.2 }, rout: { at: [2.25, 0.9], state: "rout", disorder: 1 } } },
  { id: "mj", side: "J", sprite: "jinf", count: 100, cols: 10, face: toward.J, keys: { opening: { at: [1.05, 2.26] }, morning: { at: [1.02, -0.62] }, collapse: { at: [1.75, -1.08] }, rout: { at: [2.35, -1.55] } } },
  { id: "mjc", side: "J", sprite: "jcav", count: 70, cols: 10, face: toward.J, keys: { opening: { at: [1.45, 2.32] }, morning: { at: [1.42, -0.8] }, collapse: { at: [2.2, -1.25] }, rout: { at: [2.75, -1.65] } } },
  { id: "ng", side: "N", sprite: "ngun", count: 49, face: toward.N, shellsAt: shells, layouts: gunArc, keys: { opening: { layout: "camp" }, morning: { layout: "arc" }, cannonade: { layout: "arc", state: "fire" }, storm: { layout: "arc" } } },
  { id: "el", side: "N", sprite: "ele", count: 10, face: toward.N, layouts: elephants, keys: { opening: { layout: "camp" }, morning: { layout: "field" }, rout: { layout: "field", at: [0.55, 1.6], state: "rout", disorder: 1 } } },
];

const CAMPFIRES: Km[] = (() => {
  const rnd = seeded(55);
  const out: Km[] = [];
  for (let i = 0; i < 30; i++) out.push([-0.05 + rnd() * 1.65, 1.62 + rnd() * 0.7]);
  return [...out, [0.0, -0.1], [0.3, -0.05], [-0.2, 0.0], [-0.47, 0.3]];
})();

export const battle: CampaignMap = {
  id: "battle",
  chapter: "The battle",
  scale: SCALE,
  origin: ORIGIN,
  extent: EXTENT,
  baked: "/campaigns/plassey/battle",
  height,
  legend: [
    { side: "C", name: "Company" },
    { side: "N", name: "Nawab" },
    { side: "J", name: "Mir Jafar" },
  ],
  note: "Distances compressed about 16×. Each figure is about 100 men; every gun is drawn.",
  formations: FORMATIONS,
  campfires: CAMPFIRES,
  edgeFade: true,
  seeThrough: ["mango1", "mango2", "mango3", "mango4", "banyan", "palm1", "palm2", "palash", "bamboo"],
  glints: { count: 160, size: 4.3 },
  arrowWidth: 1.2,
};

const CAMEL_PATH = smooth([[0.8, 2.12], [0.86, 2.4], [0.98, 2.72], [1.1, 3.0], [1.18, 3.35]], 10);

export const BATTLE_STAGES: Stage[] = [
  {
    id: "opening", map: "battle", light: "day", camera: [0.62, 0.62, 0.42],
    labels: [["Hunting lodge", LODGE, "place"], ["Mango grove", [0.12, -0.22], "place"], ["Nawab's entrenched camp", [0.8, 2.3], "place"], ["Bhagirathi", [-1.0, 1.4], "river"], ["Village", [0.15, -0.92], "place"], ["Tank (reservoir)", TANK, "place"], ["Entrenchment", [1.05, 1.5], "place"], ["Mud bank", [0.62, -0.05], "place"]],
  },
  {
    id: "arrival", map: "battle", light: "night", rain: 0.25, frame: [[1.25, 1.95]],
    labels: [["Clive's army", "ce", "C"], ["The Nawab's camp, about 50,000", [0.8, 2.0], "N"], ["Hunting lodge", LODGE, "place"]],
  },
  {
    id: "morning", map: "battle", light: "morning", frame: [[1.62, 0.7], [1.02, -0.75]],
    labels: [["Clive", "ce", "C"], ["Mir Madan", "mmc", "N"], ["Mir Jafar", "mj", "J"], ["French gunners", "fr", "F"], ["Siraj ud-Daula's tent", ROYAL, "N"]],
    arrows: [
      { side: "N", path: [[0.3, 1.9], [0.45, 1.4], [0.55, 1.12]] },
      { side: "N", path: [[0.85, 1.95], [0.95, 1.4], [0.98, 0.98]] },
      { side: "N", path: [[1.25, 1.8], [1.24, 1.1], [1.22, 0.56]] },
      { side: "N", path: [[0.6, 2.2], [1.15, 1.2], [1.28, 0.05]] },
      { side: "J", path: [[1.05, 2.25], [1.35, 0.8], [1.05, -0.5]] },
    ],
  },
  {
    id: "cannonade", map: "battle", light: "day",
    frame: [[0.34, 0.92], [1.18, -0.04], [0.91, -0.7], [-0.22, 0.27]],
    labels: [["Behind the mud bank", "ce", "C"], ["53 guns, spread wide", [0.95, 0.72], "N"], ["Mud bank", [-0.22, 0.27], "place"]],
    arrows: [{ side: "C", path: [[0.18, 0.3], [0.18, 0.1]] }],
  },
  {
    id: "waits", map: "battle", light: "day", camera: [1.12, -0.5, 0.85],
    labels: [["Mir Jafar, holding back", "mj", "J"], ["His cavalry", "mjc", "J"]],
  },
  {
    id: "storm", map: "battle", light: "storm", rain: 1, camera: [0.55, 0.5, 0.55],
    labels: [["Guns fall silent", [0.95, 0.72], "N"], ["Powder kept dry", "ce", "C"]],
  },
  {
    id: "charge", map: "battle", light: "clearing", rain: 0.3, camera: [0.62, 0.5, 0.88], volley: 2.2,
    labels: [["Mir Madan falls", [0.62, 0.42], "N"], ["Company's right", "cs2", "C"]],
    arrows: [{ side: "N", path: [[0.98, 0.9], [0.85, 0.6], [0.66, 0.45]] }],
  },
  {
    id: "collapse", map: "battle", light: "day", camera: [0.6, 0.55, 0.62],
    labels: [["Kilpatrick, without orders", "cg", "C"], ["Mir Jafar draws off", "mj", "J"]],
    arrows: [
      { side: "C", path: [[0.03, 0.12], [0.06, 0.45], [0.1, 0.72]] },
      { side: "J", path: [[1.02, -0.62], [1.4, -0.85], [1.72, -1.05]] },
      { side: "N", path: [[0.66, 0.45], [0.85, 0.8], [1.03, 1.1]] },
    ],
  },
  {
    id: "rout", map: "battle", light: "dusk", camera: [0.85, 1.55, 0.46],
    labels: [["Abandoned guns", [1.1, 0.6], "N"], ["Siraj ud-Daula escapes on a camel", "@camel", "N"], ["Company pursues", "ce", "C"], ["To Murshidabad, about 40 km", [0.6, 2.9], "place"]],
    arrows: [
      { side: "N", path: [[0.6, 1.2], [0.7, 1.9], [0.8, 2.6]] },
      { side: "N", path: [[1.3, 0.7], [1.6, 1.4], [1.9, 2.0]] },
      { side: "N", path: [[1.36, 0.1], [1.8, 0.5], [2.2, 0.9]] },
      { side: "C", path: [[0.2, 0.1], [0.28, 0.5], [0.36, 0.8]] },
    ],
    actors: [{ id: "camel", sprite: "camel", side: "N", path: CAMEL_PATH, speed: 5, delay: 1.6, trail: true }],
  },
];
