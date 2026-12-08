/* A step's actors: figures that stand or travel a path, with their trail, torches and fire. */
import { Graphics, Sprite } from "pixi.js";
import { along, clamp, cumulative, densify, headingOf, iso } from "../geometry";
import type { Actor, Campaign, Pt, Stage } from "../types";
import type { Sight } from "./fog";
import type { Textures } from "./textures";
import { FLAT, type MapView, type Unit } from "./world";

interface Live {
  def: Actor;
  u: Unit;
  pts?: Pt[];
  L?: number[];
  face?: Pt;
  gap: number;
  lat: number;
  delay: number;
  speed: number;
  afloat: boolean;
  torch?: Sprite;
}

const DOT_SPACING = 1.7;

export class Actors {
  private live: Live[] = [];
  private t = 0;
  private torches: Sprite[] = [];
  private fire: Sprite | null = null;
  private flags: Graphics[] = [];
  private done: Pt[][] = [];
  private trail: Pt[] = [];
  private trailDirty = false;
  private trailTimer = 0;

  constructor(private view: MapView, private campaign: Campaign, private tex: Textures) {}

  /** Brings on step `k`'s actors, and the trail of the journey so far. */
  enter(stages: readonly Stage[], k: number) {
    const { view, campaign } = this;
    this.clear();
    this.t = 0;
    const stage = stages[k];
    for (const def of stage.actors ?? []) {
      const role = campaign.roles[def.sprite];
      const pts = def.path?.map(view.toM);
      const a: Live = {
        def, pts, u: null!,
        L: pts && cumulative(pts),
        face: def.face && view.toM(def.face),
        gap: def.gap ?? 0, lat: def.lat ?? 0, delay: def.delay ?? 0, speed: def.speed ?? 1,
        afloat: !!role?.afloat,
      };
      const p0 = a.pts ? along(a.pts, a.L!, -a.gap) : { x: view.toM(def.at!)[0], z: view.toM(def.at!)[1], dx: 0, dz: 0 };
      const u = view.add(def.sprite, p0.x, p0.z, { fps: role?.fps ?? 9 });
      if (!u) continue;
      if (a.afloat) u.h = 0;
      if (a.face) u.dir = headingOf(a.face[0] - p0.x, a.face[1] - p0.z);
      else if (a.pts) u.dir = headingOf(p0.dx, p0.dz);
      if (def.torch) {
        a.torch = this.glowSprite();
        this.torches.push(a.torch);
      }
      a.u = u;
      view.movers.add(u);
      this.live.push(a);
    }
    if (stage.fire) {
      const [x, z] = view.toM(stage.fire);
      this.fire = this.glowSprite();
      const [px, py] = iso(x, z, view.heightAt(x, z));
      this.fire.position.set(px, py - 4);
    }
    if (view.map.journey) this.journeySoFar(stages, k);
    this.tick(0);
  }

  get busy() {
    return this.live.some((a) => a.u.anim !== "idle" || (a.u.alpha > 0 && a.u.alpha < 1));
  }

  /** Moves the actors on; returns their sightlines for the fog. */
  tick(dt: number, clock = 0, night = 0): Sight[] {
    const { view } = this;
    this.t += dt;
    const sights: Sight[] = [];
    for (const a of this.live) {
      const u = a.u;
      u.t += dt;
      if (a.pts) {
        const s = (this.t - a.delay) * a.speed;
        const end = a.L![a.L!.length - 1] - a.gap;
        const cur = Math.min(s - a.gap, end);
        const moving = s > 0 && s - a.gap < end;
        const p = along(a.pts, a.L!, cur);
        const l = Math.hypot(p.dx, p.dz) || 1;
        u.x = p.x - (p.dz / l) * a.lat;
        u.z = p.z + (p.dx / l) * a.lat;
        if (!a.afloat) u.h = view.heightAt(u.x, u.z);
        const gait = this.campaign.roles[a.def.sprite]?.gait ?? "walk";
        if (moving) {
          u.dir = headingOf(p.dx, p.dz);
          const want = u.sheet.body[gait] ? gait : "idle";
          if (u.anim !== want) u.anim = want;
        } else {
          if (u.anim !== "idle") {
            u.anim = "idle";
            u.t = 0;
          }
          if (a.face) u.dir = headingOf(a.face[0] - u.x, a.face[1] - u.z);
        }
        u.alpha = cur < -2 ? 0 : clamp((cur + 2) / 3, 0, 1);
      }
      if (a.def.vision && u.alpha > 0.5) sights.push([u.x, u.z, a.def.vision]);
      if (a.torch) a.torch.position.set(...iso(u.x, u.z, u.h + 2.4));
      if (a.def.trail && u.alpha > 0.5 && u.anim !== "idle") {
        const last = this.trail[this.trail.length - 1];
        if (!last || Math.hypot(last[0] - u.x, last[1] - u.z) > 0.8) {
          this.trail.push([u.x, u.z]);
          this.trailDirty = true;
        }
      }
    }
    for (const t of this.torches) {
      t.alpha = night * (0.8 + 0.2 * Math.sin(clock * 9 + t.x));
      t.scale.set(0.75);
    }
    if (this.fire) {
      this.fire.alpha = 0.55 + 0.3 * night + 0.15 * Math.sin(clock * 7);
      this.fire.scale.set(0.55 + 0.05 * Math.sin(clock * 5));
      if (Math.random() < dt * 3) view.wisp(this.fire.position);
    }
    this.trailTimer -= dt;
    if (this.trailDirty && this.trailTimer <= 0) {
      this.trailTimer = 0.1;
      this.trailDirty = false;
      this.drawTrail();
    }
    return sights;
  }

  anchor(id: string): [number, number, number] | null {
    const a = this.live.find((q) => q.def.id === id);
    return a && a.u.alpha >= 0.3 ? [a.u.x, a.u.z, a.u.h + 2.4] : null;
  }

  position(id: string): Pt | null {
    const a = this.live.find((q) => q.def.id === id);
    return a ? [a.u.x, a.u.z] : null;
  }

  *dots(): Generator<[string, number, number]> {
    for (const a of this.live) if (a.u.alpha >= 0.3) yield [a.def.side, a.u.x, a.u.z];
  }

  setFlagAlpha(alpha: number) {
    for (const f of this.flags) f.alpha = alpha;
  }

  clear() {
    for (const a of this.live) this.view.remove(a.u);
    for (const t of this.torches) t.destroy();
    for (const f of this.flags) f.destroy();
    this.fire?.destroy();
    this.live = [];
    this.torches = [];
    this.flags = [];
    this.fire = null;
    this.done = [];
    this.trail = [];
    this.view.trail.clear();
  }

  /** Every earlier step's route, with a flag at the start and where each leg ended. */
  private journeySoFar(stages: readonly Stage[], k: number) {
    const toM = this.view.toM;
    let first = true;
    for (let s = 0; s <= k; s++) {
      for (const a of stages[s].actors ?? []) {
        if (!a.trail || !a.path) continue;
        const pts = densify(a.path.map(toM), DOT_SPACING);
        if (first) {
          this.flag(pts[0]);
          first = false;
        }
        if (s === k) continue;
        this.done.push(pts);
        this.flag(pts[pts.length - 1]);
      }
      if (s < k && stages[s].trailAfter) this.done.push(densify(stages[s].trailAfter!.map(toM), DOT_SPACING));
    }
    this.drawTrail();
  }

  private drawTrail() {
    const g = this.view.trail;
    g.clear();
    for (const pts of [...this.done, this.trail]) {
      let acc = Infinity;
      for (let i = 0; i < pts.length; i++) {
        if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc < DOT_SPACING) continue;
        acc = 0;
        const x = pts[i][0] * FLAT, z = pts[i][1] * FLAT;
        g.circle(x, z, 0.55 * FLAT).fill({ color: 0x241a0c, alpha: 0.55 });
        g.circle(x, z, 0.36 * FLAT).fill({ color: 0xf0c040, alpha: 0.95 });
      }
    }
  }

  private flag([x, z]: Pt) {
    const g = new Graphics();
    const [px, py] = iso(x, z, this.view.heightAt(x, z));
    g.moveTo(0, 0).lineTo(0, -46).stroke({ width: 2.4, color: 0x2a1e10 });
    g.poly([0, -46, 22, -39, 0, -31]).fill({ color: 0xe0a020 }).stroke({ width: 1.4, color: 0x2a1e10 });
    g.ellipse(0, 0, 5, 2.5).fill({ color: 0x2a1e10, alpha: 0.5 });
    g.position.set(px, py);
    g.zIndex = py;
    this.view.units.addChild(g);
    this.flags.push(g);
  }

  private glowSprite() {
    const s = new Sprite(this.tex.glow);
    s.anchor.set(0.5);
    s.blendMode = "add";
    s.alpha = 0;
    this.view.glow.addChild(s);
    return s;
  }
}
