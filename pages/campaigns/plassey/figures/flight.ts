/* The flight: the river country from Plassey to Rajmahal, and the staging of Siraj ud-Daula's last days. */
import { projection, type Actor, type CampaignMap, type Km, type Stage, fbm, lerp, seeded, valueNoise } from "@viz/campaign";

/** Metres of diorama per km: towns and boats are drawn far larger than life. */
export const SCALE = 2;
export const ORIGIN: Km = [-20, 28];
export const EXTENT = 185;
const P = projection(SCALE, ORIGIN);

/** Where the battle map's km grid sits on this one. */
export const BATTLE_OFFSET: Km = [0.28, -43.56];
export const fromBattle = ([e, n]: Km): Km => [e + BATTLE_OFFSET[0], n + BATTLE_OFFSET[1]];

export const GANGES: Km[] = [[-41, 132], [-41, 112], [-40, 100], [-39.5, 95], [-38, 88], [-35, 76], [-33, 66], [-28, 52], [-23, 40], [-18, 34], [-8, 28], [2, 22], [12, 18], [24, 14], [36, 10], [54, 5]];
export const BHAGIRATHI: Km[] = [[-19.5, 34.5], [-16, 27], [-12, 20], [-9, 13], [-6, 7], [-4.5, 2], [-4.5, -3], [-6, -9], [-4.5, -16], [-3, -23], [-5, -30], [-7.5, -36], [-6.2, -43], [-4.5, -50], [-6, -58], [-7, -68]];
export const ROADS: Km[][] = [
  [[0.5, -42.5], [1.5, -34], [0.5, -24], [1.5, -14], [2, -8], [3.5, -4.5]],
  [[6, 7], [9, 9], [12.5, 10.5], [14, 11]],
  [[1, -1], [4, 0.5], [9, 0], [12, -1]],
  [[6, -5], [6.5, 0], [6, 6]],
];
export const PLACES = {
  plassey: [0.6, -42.6],
  lodge: [-0.19, -43.2],
  murshidabad: [7, 0],
  palace: [3.2, 3.2],
  mosque: [13.5, -3.5],
  khushbagh: [-9.6, -1.2],
  landing: [-35, 95.3],
  hut: [-31.4, 99.6],
  camp: [2.5, -39.5],
} satisfies Record<string, Km>;
/** Centre, radius and height in metres. */
const HILLS = [
  [P.toM([-63, 101]), 26, 9],
  [P.toM([-57, 88]), 15, 5.5],
  [P.toM([-66, 112]), 15, 6],
] as const;

const hillNoise = valueNoise(97);
export function height(x: number, z: number) {
  let h = 0;
  for (const [[px, pz], r, a] of HILLS) {
    const d = Math.hypot(x - px, z - pz) / r;
    if (d < 1.6) h += a * Math.exp(-d * d * 1.6);
  }
  return h ? h * (0.55 + 0.9 * fbm(hillNoise, x / 9, z / 9, 3)) : 0;
}

export const flight: CampaignMap = {
  id: "flight",
  chapter: "The flight",
  scale: SCALE,
  origin: ORIGIN,
  extent: EXTENT,
  baked: "/campaigns/plassey/flight",
  height,
  legend: [
    { side: "N", name: "Siraj ud-Daula" },
    { side: "J", name: "Mir Jafar's men" },
    { side: "C", name: "Company" },
  ],
  note: "Regional map: about 2 m of diorama for each km. Dark ground is still unexplored.",
  fog: { seen: [[PLACES.plassey, 30]], lit: [[PLACES.plassey, 18]] },
  inset: { map: "battle", offset: BATTLE_OFFSET },
  journey: true,
  glints: { count: 220, size: 7.2 },
  arrowWidth: 2.1,
};

const MURSHIDABAD_LABEL: Km = [7, 6.5];
const RAJMAHAL_LABEL: Km = [-50, 103.5];
const BHAGWANGOLA_LABEL: Km = [16.5, 8.5];

const repeat = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));

const household = (face: Km): Actor[] => [
  { sprite: "boat", side: "N", at: [-37.6, 95.3], face: [-38, 100] },
  { id: "party", sprite: "siraj", side: "N", at: [-34.6, 95.9], face },
  { sprite: "woman", side: "N", at: [-34.1, 95.0], face },
  { sprite: "woman2", side: "N", at: [-34.9, 94.6], face },
  { sprite: "woman", side: "N", at: [-33.9, 94.2], face },
];

const townsfolk = (() => {
  const street = (e: number) => (e < 4 ? lerp(-1, 0.5, (e - 1) / 3) : e < 9 ? lerp(0.5, 0, (e - 4) / 5) : lerp(0, -1, (e - 9) / 3));
  const rnd = seeded(404);
  return repeat(16, (i): Actor => {
    const e = 4.4 + i * 0.44 + (rnd() - 0.5) * 0.2, side = i % 2 ? 1 : -1, n = street(e);
    return {
      sprite: i % 5 === 3 ? "woman" : i % 7 === 2 ? "woman2" : "townsman",
      side: "T",
      at: [e, n + side * (0.95 + rnd() * 0.25)],
      face: [e, n],
    };
  });
})();

const UPRIVER: Km[] = [[13, 15.5], [2, 21], [-8, 27], [-18, 33.5], [-23, 40], [-28, 52], [-33, 66], [-35, 76], [-38, 88], [-38.6, 93], [-37.6, 95.3]];
const riders = (id: string | undefined, path: Km[]): Actor[] =>
  repeat(3, (i) => ({ id: i ? undefined : id, sprite: "jcav", side: "J", path, speed: 9, gap: i * 2.4, lat: (i - 1) * 1.2, vision: 18, delay: 1.5 }));
const CONVOY: Km[] = [[3.5, 6], [6, 7], [9, 9], [12.5, 10.5], [14, 11]];
const DOWNRIVER: Km[] = [[-37, 93], [-35.5, 78], [-31, 60], [-21, 36], [-12, 21], [-6, 9], [-2, 3]];
const TREASURE: Km[] = [[-4.4, 2], [-4.6, -3], [-6, -9], [-4.5, -16], [-3, -23], [-5, -30], [-7.5, -36], [-6.2, -43], [-4.5, -50], [-6, -58], [-7, -70]];

export const FLIGHT_STAGES: Stage[] = [
  {
    id: "murshidabad", map: "flight", light: "morning", camera: [0.9, -41.8, 0.62], follow: "siraj",
    actors: [
      { id: "siraj", sprite: "camel", side: "N", path: [fromBattle([1.1, 3.0]), [1.5, -34], [0.5, -24], [1.5, -14], [2, -8], [3.5, -4.5], [4.2, 0.5]], speed: 13, vision: 26, delay: 2.6, trail: true },
      ...repeat(5, (i): Actor => ({ sprite: "euro", side: "C", at: [2 + i * 0.55, -38.6 - (i % 2) * 0.4], face: [3.6, -40.6] })),
      { id: "mj", sprite: "jcav", side: "J", at: [3.8, -40.8], face: [2.5, -38.8] },
      { sprite: "jinf", side: "J", at: [4.6, -41.2], face: [2.5, -38.8] },
      { sprite: "jinf", side: "J", at: [4.2, -41.8], face: [2.5, -38.8] },
    ],
    labels: [["Siraj ud-Daula", "@siraj", "N"], ["Clive salutes Mir Jafar", "@mj", "J"], ["Battlefield, 23 June", fromBattle([0.2, -1.1]), "place"], ["Murshidabad", MURSHIDABAD_LABEL, "place"], ["Bhagirathi (Hughli)", [-9.5, -16], "river"]],
  },
  {
    id: "palace", map: "flight", light: "night", camera: [6, 3, 0.7], follow: "convoy",
    actors: [
      { id: "convoy", sprite: "palki", side: "N", path: CONVOY, speed: 3.2, vision: 22, torch: true, trail: true },
      { sprite: "cart", side: "N", path: CONVOY, speed: 3.2, gap: 6.5 },
      { sprite: "cart", side: "N", path: CONVOY, speed: 3.2, gap: 12.5, torch: true },
      { sprite: "ele", side: "N", path: CONVOY, speed: 3.2, gap: 19.5 },
      { sprite: "ele", side: "N", path: CONVOY, speed: 3.2, gap: 26.5, torch: true },
    ],
    labels: [["Siraj ud-Daula and his household", "@convoy", "N"], ["Palace", [3.2, 8.4], "place"], ["Bhagwangola", BHAGWANGOLA_LABEL, "place"]],
  },
  {
    id: "upriver", map: "flight", light: "day", camera: [12, 14, 0.42], follow: "boat",
    actors: [
      { id: "boat", sprite: "boat", side: "N", path: UPRIVER, speed: 26, vision: 28, trail: true },
      { sprite: "barge", side: "N", path: UPRIVER, speed: 26, gap: 8 },
      ...riders("miran", [[7, 0], [12, -4], [20, -9], [28, -16]]),
      ...riders(undefined, [[5, -3], [3, -12], [1.5, -20], [1, -28]]),
      ...riders(undefined, [[4, 3], [0, 8], [-3, 15], [-6, 22]]),
    ],
    labels: [["Siraj ud-Daula", "@boat", "N"], ["Miran's horsemen", "@miran", "J"], ["Bhagwangola", BHAGWANGOLA_LABEL, "place"], ["Ganges", [28, 18.5], "river"], ["Murshidabad", MURSHIDABAD_LABEL, "place"]],
  },
  {
    id: "khichri", map: "flight", light: "day", camera: [-37, 95.5, 0.78], fire: [-34.4, 94.6],
    actors: [
      ...household([-34.4, 94.6]).map((a) => (a.id === "party" ? { ...a, vision: 22 } : a)),
      { id: "dana", sprite: "fakir", side: "J", path: [[-31.8, 98.6], [-33.4, 96.6], [-33.0, 97.6], [-35.4, 97.9], [-36.6, 98.0]], speed: 0.7, delay: 1 },
      { id: "msg", sprite: "barge", side: "J", path: [[-36.8, 97.6], [-40, 98.2], [-43.2, 98.4]], speed: 2.4, delay: 4.5, vision: 16 },
    ],
    labels: [["Siraj ud-Daula", "@party", "N"], ["Shah Dana's hut", [-31.4, 100.6], "J"], ["Word sent across the river", "@msg", "J"], ["Rajmahal", RAJMAHAL_LABEL, "place"], ["Rajmahal hills", [-63, 107], "place"]],
  },
  {
    id: "taken", map: "flight", light: "day", camera: [-38.5, 96, 0.66],
    actors: [
      ...household([-36, 96.5]),
      ...repeat(3, (i): Actor => ({ id: i ? undefined : "mq", sprite: "boatq", side: "J", path: [[-44.6, 96.6 + i * 1.6], [-41, 96.2 + i * 1.3], [-37.4, 96.4 + i * 1.1]], speed: 2.6, vision: 20 })),
      ...repeat(9, (i): Actor => {
        const a = -0.3 + (i / 8) * 4.6, cx = -34.4, cy = 95.1;
        return { sprite: "jinf", side: "J", path: [[-36.6, 96.6 + (i % 3) * 0.9], [cx + Math.cos(a) * 1.9, cy + Math.sin(a) * 1.6]], speed: 1.1, delay: 4.3 + i * 0.12, face: [cx, cy] };
      }),
    ],
    labels: [["Mir Qasim's men", "@mq", "J"], ["Siraj ud-Daula", "@party", "N"], ["Rajmahal", RAJMAHAL_LABEL, "place"]],
    trailAfter: DOWNRIVER,
    arrows: [{ side: "J", path: DOWNRIVER }],
  },
  {
    id: "mahmedy-beg", map: "flight", light: "dusk", camera: [7, 1, 0.82],
    actors: [{ id: "ele", sprite: "ele", side: "J", path: [[2.4, -0.6], [4, 0.5], [9, 0], [11.5, -1]], speed: 1.15, delay: 0.6 }, ...townsfolk],
    labels: [["Carried through the city", "@ele", "J"], ["Murshidabad", MURSHIDABAD_LABEL, "place"]],
  },
  {
    id: "begums", map: "flight", light: "clearing", camera: [-5, 0.5, 0.72],
    actors: [
      { id: "lutf", sprite: "woman", side: "N", at: [0.6, -1.0], face: [-4, -1] },
      { sprite: "woman2", side: "N", at: [1.0, -1.6], face: [-4, -1] },
    ],
    reveal: [[PLACES.khushbagh, 24]],
    labels: [["Khushbagh: Aliverdi Khan and his household", [-9.6, -6.2], "place"], ["Lutf un-Nissa, spared", "@lutf", "N"], ["Hughli", [-5.6, -11], "river"]],
  },
  {
    id: "treasure", map: "flight", light: "day", camera: [-2, -8, 0.5], follow: "b12",
    actors: repeat(40, (i): Actor => ({
      id: i === 12 ? "b12" : i === 0 ? "lead" : undefined,
      sprite: i % 4 === 0 ? "boatq" : "barge",
      side: i % 4 === 0 ? "C" : "N",
      path: TREASURE, speed: 5.2, gap: i * 3.6, lat: ((i % 3) - 1) * 1.05,
      vision: i % 6 === 0 ? 18 : 0,
    })),
    labels: [["Rs75 lakh for the Company", "@b12", "C"], ["Murshidabad", MURSHIDABAD_LABEL, "place"], ["Plassey", [-2, -46], "place"]],
    arrows: [{ side: "C", path: [[-6, -48], [-5.2, -56], [-6.4, -66]] }],
  },
  {
    id: "notes", map: "flight", light: "day", camera: [-16, 26, 0.2],
    labels: [["Battlefield", fromBattle([0.2, -1.1]), "place"], ["Rajmahal", RAJMAHAL_LABEL, "place"], ["Bhagwangola", BHAGWANGOLA_LABEL, "place"], ["Murshidabad", MURSHIDABAD_LABEL, "place"], ["Ganges", [28, 18.5], "river"], ["Bhagirathi (Hughli)", [-9.5, -16], "river"]],
  },
];
