/* Bake-time ground painting: procedural tiles, masked layers, field plots, hillshade and earthworks. Never shipped to readers. */
import { SUN, clamp, fbm, lerp, valueNoise, type Noise } from "../geometry";
import type { Pt } from "../types";

type Rnd = () => number;

export interface TileOptions {
  clump?: number;
  grain?: number;
  blades?: number;
  pebbles?: number;
  litter?: number;
  ripple?: boolean;
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** A seamless 256 px tile blending two colours through noise, with optional blades, pebbles, litter or ripples. */
export function tile(seed: number, c0: string, c1: string, o: TileOptions = {}) {
  const N = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d")!;
  const id = g.createImageData(N, N), d = id.data;
  const n1 = valueNoise(seed, 8), n2 = valueNoise(seed + 9, 32);
  const A = rgb(c0), B = rgb(c1);
  let s = seed * 31 + 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const t = fbm(n1, (x / N) * 8, (y / N) * 8, 3);
      const u = fbm(n2, (x / N) * 32, (y / N) * 32, 2);
      const k = clamp((t - 0.3) * 2.2, 0, 1);
      const cl = o.clump ? (u < 0.38 ? 1 - o.clump : 1) : 1;
      const j = 1 + (rnd() - 0.5) * (o.grain ?? 0.12);
      const i = (y * N + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] = clamp((A[c] + (B[c] - A[c]) * k) * cl * j * (1 + (u - 0.5) * 0.12), 0, 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  for (let i = 0; i < (o.blades ?? 0); i++) {
    const x = rnd() * N, y = rnd() * N;
    g.strokeStyle = rnd() < 0.5 ? "rgba(40,62,18,.55)" : "rgba(170,190,90,.45)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 3);
    g.stroke();
  }
  for (let i = 0; i < (o.pebbles ?? 0); i++) {
    g.fillStyle = rnd() < 0.5 ? "rgba(70,50,28,.5)" : "rgba(230,210,170,.5)";
    g.beginPath();
    g.arc(rnd() * N, rnd() * N, 0.6 + rnd() * 1.4, 0, 7);
    g.fill();
  }
  for (let i = 0; i < (o.litter ?? 0); i++) {
    g.fillStyle = `rgba(${(90 + rnd() * 40) | 0},${(70 + rnd() * 20) | 0},30,.5)`;
    g.fillRect(rnd() * N, rnd() * N, 2, 1.5);
  }
  if (o.ripple) {
    g.strokeStyle = "rgba(255,245,215,.18)";
    g.lineWidth = 1.2;
    for (let y = 6; y < N; y += 11) {
      g.beginPath();
      for (let x = 0; x <= N; x += 8) g.lineTo(x, y + Math.sin(x / 19 + y) * 2.5);
      g.stroke();
    }
  }
  return cv;
}

export type PlotKind = "young" | "flooded" | "ripe" | "stubble";
/** x0, z0, side in metres, crop, furrows along x. */
export type Plot = [number, number, number, PlotKind, boolean];

const CROPS: Record<PlotKind, [string, string, string]> = {
  young: ["#7fa443", "#97b955", "rgba(52,80,22,.55)"],
  flooded: ["#6e9893", "#7fa8a0", "rgba(64,110,40,.75)"],
  ripe: ["#c4ab52", "#d6bf66", "rgba(140,110,40,.5)"],
  stubble: ["#a68f5a", "#b49d66", "rgba(110,88,50,.55)"],
};

/**
 * A square of ground `2 × extent` metres a side, painted at `ppm` pixels per
 * metre, with `cells` mask cells per metre for the layer fields.
 */
export class GroundCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  /** Cells per side of the field grids. */
  readonly n: number;
  readonly size: number;
  private tmp: HTMLCanvasElement;
  private tg: CanvasRenderingContext2D;
  private mask: HTMLCanvasElement;
  private mg: CanvasRenderingContext2D;

  constructor(readonly extent: number, readonly ppm: number, readonly cells: number) {
    this.size = Math.round(extent * 2 * ppm);
    this.n = Math.round(extent * 2 * cells);
    const make = (s: number) => {
      const c = document.createElement("canvas");
      c.width = c.height = s;
      return c;
    };
    this.canvas = make(this.size);
    this.g = this.canvas.getContext("2d")!;
    this.tmp = make(this.size);
    this.tg = this.tmp.getContext("2d")!;
    this.mask = make(this.n);
    this.mg = this.mask.getContext("2d")!;
  }

  /** Metres to canvas pixels. */
  px = (x: number, z: number): Pt => [(x + this.extent) * this.ppm, (z + this.extent) * this.ppm];

  /** The centre of field cell (i, j), in metres. */
  cellCentre = (i: number, j: number): Pt => [(i + 0.5) / this.cells - this.extent, (j + 0.5) / this.cells - this.extent];

  /** The field cell under a point, or -1 off the ground. */
  cell = (x: number, z: number) => {
    const i = Math.floor((x + this.extent) * this.cells), j = Math.floor((z + this.extent) * this.cells);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i;
  };

  field = () => new Float32Array(this.n * this.n);

  fill(t: HTMLCanvasElement) {
    this.g.fillStyle = this.g.createPattern(t, "repeat")!;
    this.g.fillRect(0, 0, this.size, this.size);
  }

  /** Paints the tile wherever the field is above zero, at the field's strength. */
  layer(field: Float32Array, t: HTMLCanvasElement) {
    this.putMask((q, d) => {
      d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = 255;
      d[q * 4 + 3] = clamp(field[q], 0, 1) * 255;
    });
    const { tg, size } = this;
    tg.globalCompositeOperation = "source-over";
    tg.clearRect(0, 0, size, size);
    tg.fillStyle = tg.createPattern(t, "repeat")!;
    tg.fillRect(0, 0, size, size);
    tg.globalCompositeOperation = "destination-in";
    tg.imageSmoothingEnabled = true;
    tg.imageSmoothingQuality = "high";
    tg.drawImage(this.mask, 0, 0, size, size);
    this.g.drawImage(this.tmp, 0, 0);
  }

  plots(list: readonly Plot[], rnd: Rnd, style: { furrow: number; spacing: number; floodGlints: boolean; dashes: (k: PlotKind) => boolean }) {
    const { g, ppm } = this;
    for (const [x0, z0, w, kind, alongX] of list) {
      const [a, b] = this.px(x0, z0), s = w * ppm, c = CROPS[kind];
      const gr = g.createLinearGradient(a, b, a + s, b + s);
      gr.addColorStop(0, c[1]);
      gr.addColorStop(1, c[0]);
      g.fillStyle = gr;
      g.fillRect(a, b, s, s);
      g.save();
      g.beginPath();
      g.rect(a, b, s, s);
      g.clip();
      g.strokeStyle = c[2];
      g.lineWidth = kind === "flooded" ? style.furrow * 0.7 : style.furrow;
      if (style.dashes(kind)) g.setLineDash(kind === "flooded" ? [3, 3] : [2, 3]);
      g.beginPath();
      for (let t = style.spacing * 0.6; t < s; t += style.spacing) {
        if (alongX) {
          g.moveTo(a, b + t);
          g.lineTo(a + s, b + t);
        } else {
          g.moveTo(a + t, b);
          g.lineTo(a + t, b + s);
        }
      }
      g.stroke();
      g.setLineDash([]);
      if (kind === "flooded" && style.floodGlints) {
        g.strokeStyle = "rgba(235,245,240,.35)";
        g.lineWidth = 1.6;
        for (let k = 0; k < 6; k++) {
          const u = a + rnd() * s, v = b + rnd() * s;
          g.beginPath();
          g.moveTo(u, v);
          g.lineTo(u + 14 + rnd() * 20, v + 14 + rnd() * 20);
          g.stroke();
        }
      }
      g.restore();
      const bw = 0.45 * ppm;
      g.fillStyle = "#a98c5c";
      g.fillRect(a - bw, b - bw, s + 2 * bw, bw);
      g.fillRect(a - bw, b + s, s + 2 * bw, bw);
      g.fillRect(a - bw, b, bw, s);
      g.fillRect(a + s, b, bw, s);
      g.fillStyle = "rgba(255,240,200,.35)";
      g.fillRect(a - bw, b - bw, bw * 0.45, s + 2 * bw);
      g.fillStyle = "rgba(50,35,15,.35)";
      g.fillRect(a + s, b - bw, bw * 0.5, s + 2 * bw);
    }
  }

  /** White foam strokes along both banks of a river, `offset` metres out from its line. */
  foam(river: readonly Pt[], offset: (rnd: Rnd) => number, rnd: Rnd, skip: number, length: [number, number], thickness: number, alpha: number) {
    const g = this.g;
    g.fillStyle = `rgba(240,248,245,${alpha})`;
    for (let i = 1; i < river.length - 1; i++) {
      const [x, z] = river[i];
      const dx = river[i + 1][0] - river[i - 1][0], dz = river[i + 1][1] - river[i - 1][1];
      const l = Math.hypot(dx, dz) || 1;
      for (const sd of [-1, 1]) {
        if (rnd() < skip) continue;
        const off = offset(rnd);
        const [u, v] = this.px(x - (dz / l) * off * sd, z + (dx / l) * off * sd);
        g.beginPath();
        g.ellipse(u, v, length[0] + rnd() * length[1], thickness, Math.atan2(dz, dx), 0, 7);
        g.fill();
      }
    }
  }

  /** Light and shade from the height field, lit by the bake's sun, broken up by low-frequency noise. */
  hillshade(H: Float32Array, noise: Noise, noiseScale: number, contrast: number, shade: number) {
    const { n, cells } = this;
    const e = 1 / cells;
    this.putMask((q, d) => {
      const i = q % n, j = (q - i) / n;
      const hx = (H[j * n + Math.min(n - 1, i + 1)] - H[j * n + Math.max(0, i - 1)]) / (2 * e);
      const hz = (H[Math.min(n - 1, j + 1) * n + i] - H[Math.max(0, j - 1) * n + i]) / (2 * e);
      const l = Math.hypot(-hx, 1, -hz);
      const lit = (-hx * SUN[0] + SUN[1] - hz * SUN[2]) / l / SUN[1];
      const b = (lit - 1) * contrast + (fbm(noise, i / cells / noiseScale, j / cells / noiseScale, 3) - 0.5) * 0.21;
      if (b > 0) {
        d[q * 4] = 255; d[q * 4 + 1] = 248; d[q * 4 + 2] = 220;
        d[q * 4 + 3] = Math.min(0.5, b) * 255;
      } else {
        d[q * 4] = 30; d[q * 4 + 1] = 22; d[q * 4 + 2] = 8;
        d[q * 4 + 3] = Math.min(shade, -b) * 255;
      }
    });
    this.g.imageSmoothingEnabled = true;
    this.g.imageSmoothingQuality = "high";
    this.g.drawImage(this.mask, 0, 0, this.size, this.size);
  }

  /** Three-stroke grass tufts scattered wherever `ok` allows; `color` picks each tuft's stroke. */
  grass(count: number, rnd: Rnd, scale: number, ok: (q: number) => boolean, color: (q: number) => string) {
    const g = this.g, e = this.extent;
    for (let i = 0; i < count; i++) {
      const x = -e + rnd() * e * 2, z = -e + rnd() * e * 2, q = this.cell(x, z);
      if (q < 0 || !ok(q)) continue;
      const [u, v] = this.px(x, z);
      g.strokeStyle = color(q);
      g.lineWidth = scale > 0.95 ? 1.1 : 1;
      g.beginPath();
      g.moveTo(u, v);
      g.lineTo(u - 1.6 * scale, v - 4 * scale);
      g.moveTo(u, v);
      g.lineTo(u + 0.8 * scale, v - 5 * scale);
      g.moveTo(u, v);
      g.lineTo(u + 2.4 * scale, v - 3.2 * scale);
      g.stroke();
    }
  }

  flowers(count: number, rnd: Rnd, radius: number, ok: (q: number) => boolean) {
    const g = this.g, e = this.extent;
    for (let i = 0; i < count; i++) {
      const x = -e + rnd() * e * 2, z = -e + rnd() * e * 2, q = this.cell(x, z);
      if (q < 0 || !ok(q)) continue;
      const [u, v] = this.px(x, z);
      g.fillStyle = rnd() < 0.6 ? "#ead25a" : "#f4efe2";
      g.beginPath();
      g.arc(u, v, radius, 0, 7);
      g.fill();
    }
  }

  /** Cuts the ground to the field's alpha: the ragged edge of the diorama. */
  clip(edge: Float32Array) {
    this.putMask((q, d) => (d[q * 4 + 3] = edge[q] * 255));
    this.g.globalCompositeOperation = "destination-in";
    this.g.drawImage(this.mask, 0, 0, this.size, this.size);
    this.g.globalCompositeOperation = "source-over";
  }

  /**
   * An earth bank: a sunlit face, a shaded face, a crest and a cast shadow,
   * stroked span by span so its width wanders like dug earth. With `ditch`, a
   * wet ditch is cut on the side facing that point.
   */
  earthwork(line: readonly Pt[], width: number, rnd: Rnd, ditch?: Pt) {
    const g = this.g, ppm = this.ppm;
    const sh = [SUN[0], SUN[2]], sl = Math.hypot(sh[0], sh[1]);
    sh[0] /= sl;
    sh[1] /= sl;
    const pts: Pt[] = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6));
      for (let k = 1; k <= n; k++) pts.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
    }
    const ns = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [-dz / l, dx / l] as Pt;
    });
    const off = (from: readonly Pt[], by: (p: Pt, n: Pt) => number) =>
      from.map((p, i): Pt => {
        const d = by(p, ns[i]);
        return [p[0] + ns[i][0] * d, p[1] + ns[i][1] * d];
      });
    const sunSide = (n: Pt) => Math.sign(n[0] * sh[0] + n[1] * sh[1]) || 1;
    const wobble = valueNoise(67);
    const stroke = (ps: readonly Pt[], w: number, color: string, wob = 0.25) => {
      g.strokeStyle = color;
      g.lineCap = "round";
      for (let i = 1; i < ps.length; i++) {
        const [u0, v0] = this.px(...ps[i - 1]), [u1, v1] = this.px(...ps[i]);
        g.lineWidth = w * (1 + (fbm(wobble, ps[i][0] / 4, ps[i][1] / 4, 3) - 0.5) * wob * 2) * ppm;
        g.beginPath();
        g.moveTo(u0, v0);
        g.lineTo(u1, v1);
        g.stroke();
      }
    };
    if (ditch) {
      const towards = (p: Pt, n: Pt) => Math.sign(n[0] * (ditch[0] - p[0]) + n[1] * (ditch[1] - p[1])) || 1;
      const dp = off(pts, (p, n) => towards(p, n) * (width * 0.5 + 1.6));
      stroke(dp, 2.1, "rgba(92,70,40,.9)", 0.35);
      stroke(dp, 1.25, "#3d3020", 0.45);
      stroke(off(dp, (_, n) => -sunSide(n) * 0.2), 0.3, "rgba(140,165,160,.45)", 0.6);
    }
    stroke(off(pts, (_, n) => -sunSide(n) * (width * 0.55)), width * 0.95, "rgba(25,18,8,.28)", 0.3);
    stroke(pts, width, "#87673d");
    stroke(off(pts, (_, n) => sunSide(n) * width * 0.22), width * 0.42, "rgba(190,156,104,.95)", 0.45);
    stroke(off(pts, (_, n) => -sunSide(n) * width * 0.26), width * 0.4, "rgba(84,62,34,.95)", 0.45);
    stroke(pts, width * 0.1, "rgba(214,190,140,.8)", 0.8);
    for (const p of pts) {
      if (rnd() < 0.5) continue;
      const [u, v] = this.px(p[0] + (rnd() - 0.5) * width * 0.9, p[1] + (rnd() - 0.5) * width * 0.9);
      g.fillStyle = rnd() < 0.5 ? "rgba(56,40,20,.55)" : "rgba(232,212,168,.5)";
      g.beginPath();
      g.arc(u, v, 0.8 + rnd() * 1.6, 0, 7);
      g.fill();
      if (rnd() < 0.25) {
        g.strokeStyle = "rgba(60,90,30,.6)";
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(u, v);
        g.lineTo(u - 1.5, v - 4);
        g.moveTo(u, v);
        g.lineTo(u + 1.5, v - 4);
        g.stroke();
      }
    }
  }

  /** Frees the scratch canvases. */
  done() {
    this.tmp.width = this.tmp.height = 1;
  }

  private putMask(write: (q: number, d: Uint8ClampedArray) => void) {
    const id = this.mg.createImageData(this.n, this.n);
    for (let q = 0; q < this.n * this.n; q++) write(q, id.data);
    this.mg.putImageData(id, 0, 0);
  }
}

/** Distance from every field cell's centre to a polyline, out to `max` metres. */
export function distanceField(gc: GroundCanvas, pts: readonly Pt[], max: number) {
  const { n, cells, extent } = gc;
  const D = new Float32Array(n * n).fill(max);
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1];
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - max + extent) * cells));
    const i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + max + extent) * cells));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - max + extent) * cells));
    const j1 = Math.min(n - 1, Math.ceil((Math.max(az, bz) + max + extent) * cells));
    for (let j = j0; j <= j1; j++) {
      const z = (j + 0.5) / cells - extent;
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) / cells - extent;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1);
        const d = Math.hypot(ax + dx * t - x, az + dz * t - z), q = j * n + i;
        if (d < D[q]) D[q] = d;
      }
    }
  }
  return D;
}

/** Scenery placements and water samples, as `ground.json` stores them. */
export class Placements {
  private types: string[] = [];
  private flat: number[] = [];

  add(type: string, [x, z]: Pt, dir = 0) {
    let t = this.types.indexOf(type);
    if (t < 0) t = this.types.push(type) - 1;
    this.flat.push(t, round(x), round(z), dir);
  }

  toJSON(extent: number, ppm: number, water: Pt[], keep = 600) {
    const step = Math.max(1, Math.floor(water.length / keep));
    return {
      extent,
      ppm,
      water: water.filter((_, i) => i % step === 0).map(([x, z]) => [round(x), round(z)]),
      types: this.types,
      scenery: this.flat,
    };
  }
}

const round = (v: number) => Math.round(v * 100) / 100;
