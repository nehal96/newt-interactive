/* The corner map: the ground in miniature, the forces as dots, the fog, and the frame of the view. */
import type { Side } from "../types";

export class Minimap {
  private g: CanvasRenderingContext2D;
  private base: HTMLCanvasElement | null = null;
  readonly w: number;
  readonly h: number;
  private ext = 1;

  constructor(readonly canvas: HTMLCanvasElement, private sides: Record<string, Side>) {
    this.g = canvas.getContext("2d")!;
    this.w = canvas.width;
    this.h = canvas.height;
  }

  /** A new map: its ground drawn once into the diamond. */
  setGround(image: ImageBitmap, extent: number) {
    this.ext = extent;
    const { w, h } = this;
    const base = document.createElement("canvas");
    base.width = w;
    base.height = h;
    const g = base.getContext("2d")!;
    const G = image.width;
    g.setTransform(w / (2 * G), h / (2 * G), -w / (2 * G), h / (2 * G), w / 2, 0);
    g.drawImage(image, 0, 0);
    this.base = base;
  }

  toMini = (x: number, z: number): [number, number] => {
    const u = (x + this.ext) / (2 * this.ext), v = (z + this.ext) / (2 * this.ext);
    return [((u - v) * this.w) / 2 + this.w / 2, ((u + v) * this.h) / 2];
  };

  fromMini = (px: number, py: number): [number, number] => {
    const a = (px - this.w / 2) / (this.w / 2), b = py / (this.h / 2);
    return [((a + b) / 2) * 2 * this.ext - this.ext, ((b - a) / 2) * 2 * this.ext - this.ext];
  };

  draw(dots: Iterable<[string, number, number]>, frame: [number, number][], fog?: HTMLCanvasElement) {
    const { g, w, h } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    if (this.base) g.drawImage(this.base, 0, 0);
    if (fog) {
      const n = fog.width;
      g.setTransform(w / (2 * n), h / (2 * n), -w / (2 * n), h / (2 * n), w / 2, 0);
      g.drawImage(fog, 0, 0);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    for (const [side, x, z] of dots) {
      const s = this.sides[side];
      if (!s) continue;
      g.fillStyle = s.color;
      const [px, py] = this.toMini(x, z);
      g.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
    g.strokeStyle = "#fff6dc";
    g.lineWidth = 2;
    g.beginPath();
    frame.forEach(([x, z], i) => {
      const [px, py] = this.toMini(x, z);
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath();
    g.stroke();
  }
}
