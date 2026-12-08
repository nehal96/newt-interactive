/* Fog of war: dark over country nobody has passed through, lifting where the travellers can see. */
import { CanvasSource, Container, Matrix, Sprite, Texture } from "pixi.js";
import { ISO_MATRIX, densify, smoothstep } from "../geometry";
import type { Km, Pt, Stage } from "../types";
import type { MapView } from "./world";

/** [x, z, radius] in metres. */
export type Sight = [number, number, number];

const DARK = "#0d0b08";

export class Fog {
  readonly canvas: HTMLCanvasElement;
  private explored: HTMLCanvasElement;
  private ex: CanvasRenderingContext2D;
  private g: CanvasRenderingContext2D;
  private cells: Float32Array;
  private n: number;
  private ext: number;
  private source: CanvasSource;
  private sights: Sight[] = [];
  private timer = 0;

  constructor(private view: MapView) {
    this.ext = view.baked.extent;
    this.n = Math.ceil(this.ext * 2);
    const make = () => {
      const c = document.createElement("canvas");
      c.width = c.height = this.n;
      return c;
    };
    this.explored = make();
    this.canvas = make();
    this.ex = this.explored.getContext("2d")!;
    this.g = this.canvas.getContext("2d")!;
    this.cells = new Float32Array(this.n * this.n);
    this.source = new CanvasSource({ resource: this.canvas });
    const layer = new Container();
    const [a, b, c, d] = ISO_MATRIX;
    layer.setFromMatrix(new Matrix(a, b, c, d, 0, 0));
    const s = new Sprite(new Texture({ source: this.source }));
    s.position.set(-this.ext, -this.ext);
    layer.addChild(s);
    view.world.addChildAt(layer, view.world.getChildIndex(view.top));
  }

  /** How far the fog has lifted at a point, 0 to 1. */
  seenAt = (x: number, z: number) => {
    const i = Math.floor(x + this.ext), j = Math.floor(z + this.ext);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.cells[j * this.n + i];
  };

  /** Clears to what was known before step `k`: the map's own clearings, every reveal so far, and every earlier traveller's sightline. */
  reset(stages: readonly Stage[], k: number) {
    const { view } = this;
    const fog = view.map.fog!;
    this.ex.clearRect(0, 0, this.n, this.n);
    this.cells.fill(0);
    for (const [km, r] of fog.seen) this.stamp(...view.toM(km), r);
    for (let s = 0; s <= k; s++) for (const [km, r] of stages[s].reveal ?? []) this.stamp(...view.toM(km), r);
    for (let s = 0; s < k; s++) {
      for (const a of stages[s].actors ?? []) {
        if (!a.vision) continue;
        const pts: Pt[] = a.path ? densify(a.path.map(view.toM), 4) : [view.toM(a.at!)];
        for (const p of pts) this.stamp(p[0], p[1], a.vision);
      }
    }
    this.timer = 0;
  }

  /** Sightlines for this frame; the map's lit places and the step's reveals always count. */
  look(stage: Stage, travellers: Sight[]) {
    const { view } = this;
    const fixed = (list: readonly (readonly [Km, number])[]): Sight[] =>
      list.map(([km, r]) => [...view.toM(km), r] as Sight);
    this.sights = [...fixed(view.map.fog!.lit), ...fixed(stage.reveal ?? []), ...travellers];
  }

  tick(dt: number) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.1;
    for (const [x, z, r] of this.sights) this.stamp(x, z, r);
    for (const u of this.view.scenery) {
      const want = smoothstep(0.08, 0.5, this.seenAt(u.x, u.z));
      const cur = u.seen ?? 0;
      if (Math.abs(want - cur) <= 0.01 && u.seen !== undefined) continue;
      u.seen = Math.abs(want - cur) < 0.02 ? want : cur + (want - cur) * 0.5;
      this.view.refade(u);
    }
    this.paint();
  }

  private paint() {
    const { g, n } = this;
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = DARK;
    g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = "destination-out";
    g.globalAlpha = 0.6;
    g.drawImage(this.explored, 0, 0);
    g.globalAlpha = 1;
    for (const [x, z, r] of this.sights) {
      const u = x + this.ext, v = z + this.ext;
      const gr = g.createRadialGradient(u, v, r * 0.5, u, v, r);
      gr.addColorStop(0, "rgba(0,0,0,1)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(u, v, r, 0, 7);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
    this.source.update();
  }

  private stamp(x: number, z: number, r: number) {
    const u = x + this.ext, v = z + this.ext;
    const gr = this.ex.createRadialGradient(u, v, r * 0.55, u, v, r);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    this.ex.fillStyle = gr;
    this.ex.beginPath();
    this.ex.arc(u, v, r, 0, 7);
    this.ex.fill();
    const n = this.n;
    const i0 = Math.max(0, Math.floor(u - r)), i1 = Math.min(n - 1, Math.ceil(u + r));
    const j0 = Math.max(0, Math.floor(v - r)), j1 = Math.min(n - 1, Math.ceil(v + r));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i + 0.5 - u, j + 0.5 - v);
        const k = d < r * 0.55 ? 1 : d > r ? 0 : 1 - (d - r * 0.55) / (r * 0.45);
        const q = j * n + i;
        if (k > this.cells[q]) this.cells[q] = k;
      }
    }
  }

  destroy() {
    this.source.destroy();
  }
}
