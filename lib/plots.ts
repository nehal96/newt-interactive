// The homepage's plotter drawings: each motif's lines as a function of p, from 0 at rest to 1 played.
import type { Motif } from "./motifs";

export type Tone = "ink" | "pale" | "pen";
/** `w` is the stroke in pixels; a mark without one is filled. */
export type Mark = { d: string; tone: Tone; w?: number; opacity?: number };
export type PlotState = {
  p: number;
  /** The series part being pointed at, counted from 0. */
  part?: number;
};
type Point = [number, number];

export const PLOT = { w: 160, h: 100 };

const HAIR = 0.8;
const BOLD = 1.6;
const TAU = Math.PI * 2;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** This element's own share of the run, from `a` to `b`, eased out. */
const span = (p: number, a: number, b: number) => 1 - (1 - clamp((p - a) / (b - a))) ** 3;
const n = (x: number) => Math.round(x * 100) / 100;

const path = (points: Point[]) => points.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("");
const square = (x: number, y: number, s: number) => `M${n(x - s / 2)} ${n(y - s / 2)}h${n(s)}v${n(s)}h${n(-s)}z`;
const dot = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lengths = (points: Point[]) => {
  const at = [0];
  for (let i = 1; i < points.length; i++)
    at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return at;
};

/** The stretch of a line between two distances along it. */
function stretch(points: Point[], from: number, to: number): Point[] {
  const at = lengths(points);
  const out: Point[] = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const long = at[i] - at[i - 1];
    const u = clamp((from - at[i - 1]) / long);
    const v = clamp((to - at[i - 1]) / long);
    if (v <= u) continue;
    if (!out.length) out.push([mix(a[0], b[0], u), mix(a[1], b[1], u)]);
    out.push([mix(a[0], b[0], v), mix(a[1], b[1], v)]);
  }
  return out;
}

// C1-FFL. Turning on is delayed and turning off is not, so a pulse shorter than the delay never gets through.
const PULSES: Point[] = [[0.15, 0.27], [0.42, 0.84]];
const DELAY = 0.17;
const LINES = 9;

function feedForward({ p }: PlotState): Mark[] {
  const trace = (k: number) => {
    const depth = k / (LINES - 1);
    const delay = DELAY * depth * span(p, depth * 0.35, depth * 0.35 + 0.65);
    const y = 14 + k * 9.6;
    const at = (t: number) => 8 + 144 * t;
    const points: Point[] = [[at(0), y]];
    for (const [on, off] of PULSES)
      if (on + delay < off)
        points.push([at(on + delay), y], [at(on + delay), y - 6.4], [at(off), y - 6.4], [at(off), y]);
    points.push([at(1), y]);
    return path(points);
  };
  const last = trace(LINES - 1);
  const red = span(p, 0.35, 0.8);
  return [
    { d: Array.from({ length: LINES - 2 }, (_, k) => trace(k + 1)).join(""), tone: "ink", w: HAIR },
    { d: trace(0), tone: "ink", w: BOLD },
    { d: last, tone: "ink", w: BOLD },
    { d: last, tone: "pen", w: BOLD, opacity: red },
  ];
}

// Circuit evolution. A mixed population, then copies of the fittest circuit with the odd new mutation.
const WINNER: Point[] = [[0, 2], [0, 0], [1, 0], [1, 1], [2, 1], [2, 2]];
const POPULATION = (() => {
  const random = seeded(23);
  const spot = (): Point => [Math.floor(random() * 3), Math.floor(random() * 3)];
  return Array.from({ length: 18 }, (_, k) => {
    const [col, row] = [k % 6, Math.floor(k / 6)];
    const fittest = col === 2 && row === 1;
    const after = WINNER.map((q) => q);
    if (!fittest && random() < 0.22) after[1 + Math.floor(random() * 4)] = spot();
    return { col, row, fittest, before: fittest ? WINNER : WINNER.map(spot), after, far: Math.hypot(col - 2, row - 1) / 3.2 };
  });
})();

function evolution({ p }: PlotState): Mark[] {
  const drawn = POPULATION.map((cell) => {
    const t = span(p, cell.far * 0.5, cell.far * 0.5 + 0.5);
    const points = cell.before.map(([x, y], i): Point => [
      12.5 + cell.col * 25 + 5 * mix(x, cell.after[i][0], t),
      12 + cell.row * 30 + 8 * mix(y, cell.after[i][1], t),
    ]);
    return { fittest: cell.fittest, line: path(points), ends: dot(...points[0], 1.3) + dot(...points[5], 1.3) };
  });
  const rest = drawn.filter((c) => !c.fittest);
  const best = drawn.find((c) => c.fittest)!;
  const red = span(p, 0, 0.3);
  return [
    { d: rest.map((c) => c.line).join(""), tone: "ink", w: HAIR },
    { d: rest.map((c) => c.ends).join("") + best.ends, tone: "ink" },
    { d: best.line, tone: "ink", w: BOLD },
    { d: best.line, tone: "pen", w: BOLD, opacity: red },
    { d: best.ends, tone: "pen", opacity: red },
  ];
}

// Erdős–Rényi. Links go in at random, and one group suddenly takes in most of the dots.
const DOTS = Array.from({ length: 20 }, (_, i): Point => {
  const a = (i / 20) * TAU - Math.PI / 2;
  return [80 + 43 * Math.cos(a), 50 + 43 * Math.sin(a)];
});
const LINKS = (() => {
  const random = seeded(5);
  const seen = new Set<string>();
  const out: Point[] = [];
  while (out.length < 25) {
    const pair: Point = [Math.floor(random() * 20), Math.floor(random() * 20)];
    const key = [...pair].sort((a, b) => a - b).join();
    if (pair[0] === pair[1] || seen.has(key)) continue;
    seen.add(key);
    out.push(pair);
  }
  return out;
})();
const LARGEST = LINKS.map((_, last) => {
  const group = DOTS.map((_, i) => i);
  for (const [a, b] of LINKS.slice(0, last + 1)) {
    const [from, to] = [group[a], group[b]];
    group.forEach((g, i) => g === from && (group[i] = to));
  }
  const size = (g: number) => group.filter((x) => x === g).length;
  const top = group.reduce((a, b) => (size(b) > size(a) ? b : a));
  return new Set(group.flatMap((g, i) => (g === top ? [i] : [])));
});

function randomNetwork({ p }: PlotState): Mark[] {
  const t = mix(6, LINKS.length, p);
  const whole = Math.floor(t);
  const largest = LARGEST[whole - 1];
  const link = ([a, b]: Point, share = 1) =>
    path([DOTS[a], [mix(DOTS[a][0], DOTS[b][0], share), mix(DOTS[a][1], DOTS[b][1], share)]]);
  const done = LINKS.slice(0, whole);
  const joined = span(p, 0.1, 0.6);
  return [
    { d: done.filter(([a]) => !largest.has(a)).map((l) => link(l)).join(""), tone: "ink", w: HAIR, opacity: mix(1, 0.35, joined) },
    { d: done.filter(([a]) => largest.has(a)).map((l) => link(l)).join(""), tone: "ink", w: HAIR },
    { d: whole < LINKS.length && p > 0 ? link(LINKS[whole], t - whole) : "", tone: "pen", w: 1.2 },
    { d: DOTS.map((q) => dot(...q, 1.1)).join(""), tone: "ink" },
    { d: DOTS.filter((_, i) => largest.has(i)).map((q) => dot(...q, 2)).join(""), tone: "ink", opacity: joined },
  ];
}

// Systems biology. One signal passes five stations, one for each part of the series.
const ROUTE: Point[] = [[4, 72], [26, 72], [44, 54], [44, 36], [56, 24], [72, 24], [84, 36], [84, 62], [94, 72], [104, 72], [114, 62], [114, 36], [126, 24], [142, 24], [142, 58], [142, 88], [156, 88]];
const STATIONS = [1, 5, 9, 11, 14];
const LOOPS: Point[][] = [
  [[26, 72], [26, 80], [34, 90], [94, 90], [104, 80], [104, 72]],
  [[56, 24], [56, 14], [48, 8], [18, 8], [10, 16], [10, 72]],
  [[142, 58], [152, 58], [152, 10], [108, 10], [100, 18], [100, 36], [114, 36]],
  [[44, 46], [84, 46]],
];
const ROUTE_AT = lengths(ROUTE);
const ROUTE_LENGTH = ROUTE_AT[ROUTE_AT.length - 1];

function pathway({ p, part }: PlotState): Mark[] {
  const tail = 44;
  const head = p * (ROUTE_LENGTH + tail);
  const frames = STATIONS.map((i) => square(...ROUTE[i], 13)).join("");
  return [
    { d: LOOPS.map(path).join("") + path(ROUTE), tone: "ink", w: HAIR },
    { d: p > 0 && p < 1 ? path(stretch(ROUTE, head - tail, head)) : "", tone: "pen", w: 1.8 },
    { d: frames, tone: "pale" },
    { d: frames, tone: "ink", w: HAIR },
    {
      d: STATIONS.map((i) => {
        const at = ROUTE_AT[i] / (ROUTE_LENGTH + tail);
        const h = mix(1.6, 8.6, span(p, at, at + 0.2));
        return `M${ROUTE[i][0] - 4.3} ${n(ROUTE[i][1] - h / 2)}h8.6v${n(h)}h-8.6z`;
      }).join(""),
      tone: "ink",
    },
    { d: part !== undefined && STATIONS[part] ? square(...ROUTE[STATIONS[part]], 8.6) : "", tone: "pen" },
  ];
}

// Three.js. Nested cubes make a quarter turn, the inner ones trailing.
const CORNERS: Point[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

function cubes({ p }: PlotState): Mark[] {
  const cube = (i: number) => {
    const turn = 0.5 + (Math.PI / 2) * span(p, i * 0.08, i * 0.08 + 0.68);
    const s = 29.5 * (1 - i * 0.19);
    const at = (x: number, y: number, z: number): Point => {
      const depth = -x * Math.sin(turn) + z * Math.cos(turn);
      return [80 + s * (x * Math.cos(turn) + z * Math.sin(turn)), 50 + s * (y * 0.868 + depth * 0.497)];
    };
    const ring = (y: number) => path(CORNERS.map(([x, z]) => at(x, y, z))) + "z";
    return ring(-1) + ring(1) + CORNERS.map(([x, z]) => path([at(x, -1, z), at(x, 1, z)])).join("");
  };
  return [
    { d: [1, 2, 3, 4].map(cube).join(""), tone: "ink", w: 0.7 },
    { d: cube(0), tone: "ink", w: 1.3 },
  ];
}

// Kalman filters. A real one-dimensional filter, run over noisy readings.
const READINGS = (() => {
  const random = seeded(21);
  const noise = () => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(TAU * random());
  let mean = 0;
  let variance = 200;
  return Array.from({ length: 25 }, (_, i) => {
    const read = 17 * Math.sin(i / 5.2 - 0.7) + 8.5 * noise();
    variance += 12;
    const gain = variance / (variance + 72);
    mean += gain * (read - mean);
    variance *= 1 - gain;
    return { x: 11 + i * 5.75, read: Math.max(-36, Math.min(36, read)), mean, sd: Math.sqrt(variance) };
  });
})();

function kalman({ p }: PlotState): Mark[] {
  const estimate = READINGS.map((r): Point => [r.x, 50 + r.mean]);
  return [
    {
      d: READINGS.map((r, i) => {
        const from = (i / READINGS.length) * 0.6;
        const t = span(p, from, from + 0.4);
        const y = 50 + mix(r.read, r.mean, t);
        const h = mix(11, r.sd * 0.8, t);
        return path([[r.x, y - h], [r.x, y + h]]);
      }).join(""),
      tone: "ink",
      w: HAIR,
    },
    { d: READINGS.map((r) => dot(r.x, 50 + r.read, 1.1)).join(""), tone: "ink" },
    { d: p > 0 ? path(stretch(estimate, 0, lengths(estimate)[24] * p)) : "", tone: "pen", w: 1.4 },
  ];
}

// Robot localization. A real histogram filter, one row per step. Doors look alike until the robot has passed a few.
const CELLS = 16;
const BELIEF = (() => {
  const doors = new Set([2, 5, 11]);
  let robot = 2;
  let belief: number[] = Array(CELLS).fill(1 / CELLS);
  return Array.from({ length: 7 }, (_, step) => {
    if (step) {
      robot += 1;
      belief = belief.map((b, i) => 0.9 * belief[(i + CELLS - 1) % CELLS] + 0.05 * b + 0.05 * belief[(i + CELLS - 2) % CELLS]);
    }
    belief = belief.map((b, i) => b * (doors.has(i) === doors.has(robot) ? 0.93 : 0.07));
    const total = belief.reduce((a, b) => a + b);
    belief = belief.map((b) => b / total);
    return { robot, belief };
  });
})();

function localization({ p }: PlotState): Mark[] {
  const at = (i: number, row: number): Point => [80 + (i - 7.5) * 9.3, 50 + (row - 3) * 13.2];
  const side = (b: number) => 1.4 + 7.4 * Math.sqrt(b);
  const last = BELIEF[BELIEF.length - 1];
  return [
    {
      d: BELIEF.flatMap(({ belief }, row) => {
        const t = span(p, row * 0.08, row * 0.08 + 0.5);
        return belief.map((b, i) => square(...at(i, row), side(mix(BELIEF[0].belief[i], b, t))));
      }).join(""),
      tone: "ink",
      w: HAIR,
    },
    { d: square(...at(last.robot, BELIEF.length - 1), side(last.belief[last.robot])), tone: "pen", opacity: span(p, 0.45, 1) },
  ];
}

export const PLOTS: Partial<Record<Motif, (state: PlotState) => Mark[]>> = {
  circuit: feedForward,
  generations: evolution,
  network: randomNetwork,
  "network-layered": pathway,
  wireframe: cubes,
  distributions: kalman,
  bars: localization,
};
