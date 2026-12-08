/* The few soft textures drawn at start: water glint, smoke, dust and firelight. */
import { Texture } from "pixi.js";

const canvas = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!);
  return Texture.from(c);
};

const radial = (stops: [number, string][]) =>
  canvas(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    for (const [at, color] of stops) r.addColorStop(at, color);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });

const puff = (rgb: string) =>
  radial([[0, `rgba(${rgb},1)`], [0.5, `rgba(${rgb},.5)`], [1, `rgba(${rgb},0)`]]);

export function makeTextures() {
  return {
    glint: canvas(48, 10, (g) => {
      const r = g.createRadialGradient(24, 5, 0, 24, 5, 24);
      r.addColorStop(0, "rgba(255,255,255,.95)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.scale(1, 0.2);
      g.beginPath();
      g.arc(24, 25, 24, 0, 7);
      g.fill();
    }),
    smoke: puff("246,242,234"),
    dirt: puff("122,96,60"),
    glow: radial([[0, "rgba(255,214,140,1)"], [0.35, "rgba(255,150,60,.55)"], [1, "rgba(255,120,40,0)"]]),
  };
}

export type Textures = ReturnType<typeof makeTextures>;
