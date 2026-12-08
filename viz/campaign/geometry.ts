/* The diorama's projection and the small maths both the engine and the bake share. */
import type { Km, Pt } from "./types";

type XY = readonly [number, number];

/** Screen pixels per diorama metre at zoom 1. */
export const PX_PER_M = 24;
const C45 = Math.SQRT1_2;
const C30 = C45 / 2;
const UP = Math.sqrt(3) / 2;

/** Ground metres (x, z) and height h to dimetric screen pixels. */
export const iso = (x: number, z: number, h = 0): Pt => [
  (x - z) * C45 * PX_PER_M,
  (x + z) * C30 * PX_PER_M - h * UP * PX_PER_M,
];

export const uniso = (sx: number, sy: number): Pt => {
  const a = sx / (C45 * PX_PER_M);
  const b = sy / (C30 * PX_PER_M);
  return [(a + b) / 2, (b - a) / 2];
};

/** The ground plane's linear map from metres to screen pixels, as a Pixi matrix's a, b, c, d. */
export const ISO_MATRIX = [C45 * PX_PER_M, C30 * PX_PER_M, -C45 * PX_PER_M, C30 * PX_PER_M] as const;

/**
 * A map's km grid (east, north) to its diorama metres. North runs up the
 * screen, so the axes turn 45° from the ground's x and z.
 */
export const projection = (scale: number, [e0, n0]: Km) => ({
  toM: ([e, n]: Km): Pt => [
    (e - e0 - (n - n0)) * C45 * scale,
    (-(e - e0) - (n - n0)) * C45 * scale,
  ],
  toKm: (x: number, z: number): Pt => [
    e0 + (x - z) / (2 * C45 * scale),
    n0 - (x + z) / (2 * C45 * scale),
  ],
});
export type Projection = ReturnType<typeof projection>;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The baked sprites' eight headings: 0 faces the viewer, 2 screen east, 4 north, 6 west. */
export const headingOf = (vx: number, vz: number) => {
  const a = (Math.atan2(vx, vz) * 180) / Math.PI;
  return ((Math.round((a - 45) / 45) % 8) + 8) % 8;
};
export const headingVector = (dir: number): Pt => {
  const a = ((45 + dir * 45) * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
};

/** The bake's sun, as a unit vector (x, y up, z). */
export const SUN = (() => {
  const v = [-5, 14, 1.2];
  const l = Math.hypot(...v);
  return v.map((c) => c / l) as [number, number, number];
})();

/** A Catmull-Rom spline through the points, `n` samples per span. */
export function smooth(points: readonly XY[], n = 16): Pt[] {
  const out: Pt[] = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const a = points[Math.max(i - 1, 0)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(i + 2, last)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const at = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (-a[j] + c[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 +
          (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3);
      out.push([at(0), at(1)]);
    }
  }
  out.push([points[last][0], points[last][1]]);
  return out;
}

/** Distance from (x, z) to the polyline. */
export function polylineDistance(pts: readonly XY[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const l = dx * dx + dz * dz || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1);
    const ex = ax + dx * t - x, ez = az + dz * t - z;
    const d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** Cumulative lengths along a polyline, starting at 0. */
export function cumulative(pts: readonly XY[]) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) {
    L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return L;
}

/** The point at distance `s` along a polyline, with the heading of its span; before the start it extends the first span backwards. */
export function along(pts: readonly XY[], L: readonly number[], s: number) {
  if (s <= 0 || pts.length < 2) {
    const [a, b = a] = pts;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return { x: a[0] + (dx / l) * s, z: a[1] + (dz / l) * s, dx, dz };
  }
  let i = 1;
  while (i < L.length - 1 && L[i] < s) i++;
  const t = clamp((s - L[i - 1]) / (L[i] - L[i - 1] || 1), 0, 1);
  const a = pts[i - 1], b = pts[i];
  return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), dx: b[0] - a[0], dz: b[1] - a[1] };
}

/** The polyline cut at fraction k of its length. */
export function partial(pts: readonly XY[], k: number): Pt[] {
  const L = cumulative(pts);
  const limit = L[L.length - 1] * k;
  const out: Pt[] = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    if (L[i] >= limit) {
      const t = (limit - L[i - 1]) / (L[i] - L[i - 1] || 1);
      out.push([lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)]);
      break;
    }
    out.push([pts[i][0], pts[i][1]]);
  }
  return out;
}

/** Points along a polyline no further apart than `step`. */
export function densify(pts: readonly XY[], step: number): Pt[] {
  const out: Pt[] = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  }
  return out;
}

/** Park–Miller, so a seed draws the same scene on every machine. */
export function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Smooth value noise in [0, 1], optionally tiling every `period` cells. */
export function valueNoise(seed: number, period?: number) {
  const hash = (i: number, j: number) => {
    if (period) {
      i = ((i % period) + period) % period;
      j = ((j % period) + period) % period;
    }
    let h = (i * 374761393 + j * 668265263 + seed * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  return (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y);
    let fx = x - i, fy = y - j;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
export type Noise = ReturnType<typeof valueNoise>;

export function fbm(noise: Noise, x: number, y: number, octaves: number) {
  let sum = 0, amp = 0.5, freq = 1, total = 0;
  for (let k = 0; k < octaves; k++) {
    sum += amp * noise(x * freq, y * freq);
    total += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / total;
}

export const hexToNumber = (hex: string) => parseInt(hex.slice(1), 16);
export const mixColor = (a: number, b: number, t: number) => {
  const ch = (c: number, s: number) => (c >> s) & 255;
  const m = (s: number) => Math.round(lerp(ch(a, s), ch(b, s), t)) << s;
  return m(16) | m(8) | m(0);
};
