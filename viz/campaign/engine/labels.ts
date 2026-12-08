/* Map labels: italic place names on the ground, and boxed unit labels on leader lines that stack rather than overlap. */
import { Container, Graphics, Text } from "pixi.js";
import { hexToNumber } from "../geometry";
import type { Anchor, Label, Side } from "../types";

interface Live {
  c: Container;
  at: Anchor;
  place: boolean;
  w: number;
  h: number;
  color: number;
  line?: Graphics;
  lift: number;
}

export type Locate = (at: Anchor) => { sx: number; sy: number } | null;

export class Labels {
  readonly layer = new Container();
  private live: Live[] = [];

  constructor(private fonts: { display: string; ui: string }, private sides: Record<string, Side>) {}

  set(labels: readonly Label[]) {
    this.clear();
    const res = Math.min(devicePixelRatio || 1, 2);
    for (const [text, at, kind] of labels) {
      const place = kind === "place" || kind === "river";
      const c = new Container();
      c.alpha = 0;
      const t = new Text({
        text,
        resolution: res,
        style: place
          ? {
              fontFamily: this.fonts.display,
              fontStyle: "italic",
              fontSize: 17,
              fill: kind === "river" ? "#cfe8f6" : "#fbf3e0",
              stroke: { color: "#1a140c", width: 4, join: "round" },
            }
          : { fontFamily: this.fonts.ui, fontWeight: "600", fontSize: 13, fill: "#f6eedc" },
      });
      const color = place ? 0 : hexToNumber(this.sides[kind]?.color ?? "#f1e8d4");
      const l: Live = { c, at, place, w: t.width, h: t.height, color, lift: -1 };
      if (!place) {
        const pad = 7;
        const bg = new Graphics()
          .roundRect(-pad - 4, -pad + 1, t.width + pad * 2 + 4, t.height + pad * 2 - 2, 5)
          .fill({ color: 0x18140e, alpha: 0.86 })
          .rect(-pad - 4, -pad + 1, 4, t.height + pad * 2 - 2)
          .fill({ color });
        l.line = new Graphics();
        c.addChild(bg, l.line);
      }
      c.addChild(t);
      this.layer.addChild(c);
      this.live.push(l);
    }
  }

  clear() {
    for (const l of this.live) l.c.destroy({ children: true });
    this.live = [];
  }

  /** Fades, places and stacks the labels. `hidden` forces them out, as during a chapter change. Returns whether any is still fading. */
  tick(dt: number, locate: Locate, zoom: number, hidden: boolean) {
    let fading = false;
    const boxes: { l: Live; sx: number; sy: number; lift: number }[] = [];
    for (const l of this.live) {
      const p = hidden ? null : locate(l.at);
      const target = p ? 1 : 0;
      if (l.c.alpha !== target) {
        l.c.alpha = p ? Math.min(1, l.c.alpha + dt * 2.5) : Math.max(0, l.c.alpha - dt * 3);
        fading = true;
      }
      if (hidden) l.c.alpha = 0;
      if (!p) continue;
      if (l.place) l.c.position.set(p.sx - l.w / 2, p.sy - l.h / 2);
      else boxes.push({ l, sx: p.sx, sy: p.sy, lift: 44 + 10 * zoom });
    }
    boxes.sort((p, q) => q.sy - p.sy);
    for (let i = 0; i < boxes.length; i++) {
      const A = boxes[i];
      for (let pass = 0; pass < 4; pass++) {
        let hit = false;
        for (let j = 0; j < i; j++) {
          const B = boxes[j];
          const ay = A.sy - A.lift, by = B.sy - B.lift;
          if (Math.abs(A.sx - B.sx) < (A.l.w + B.l.w) / 2 + 18 && Math.abs(ay - by) < A.l.h + 16) {
            A.lift = A.sy - by + A.l.h + 16;
            hit = true;
          }
        }
        if (!hit) break;
      }
    }
    for (const { l, sx, sy, lift } of boxes) {
      l.c.position.set(sx - l.w / 2, sy - lift - l.h);
      if (Math.abs(lift - l.lift) < 0.5) continue;
      l.lift = lift;
      l.line!.clear()
        .moveTo(l.w / 2, l.h + 7)
        .lineTo(l.w / 2, lift + l.h - 4)
        .stroke({ width: 1.5, color: l.color, alpha: 0.9 });
    }
    return fading;
  }
}
