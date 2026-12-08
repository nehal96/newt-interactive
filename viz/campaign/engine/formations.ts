/* Formations: blocks and layouts of figures that march, fire, fall and rout from step to step. */
import { Sprite } from "pixi.js";
import { clamp, headingOf, headingVector, hexToNumber, lerp, mixColor, seeded } from "../geometry";
import type { Campaign, Formation, FormationState, Km, Pt, Role } from "../types";
import type { MapView, Unit } from "./world";

interface Resolved {
  at: Km;
  layout?: string;
  state: FormationState;
  disorder: number;
}

interface Figure extends Unit {
  i: number;
  col: number;
  row: number;
  scatter: Pt;
  jitter: Pt;
  timer: number;
  from: Pt;
  to: Pt;
  T: number;
  mt: number;
  dead: boolean;
  fired: boolean;
  alphaTo: number;
  occluded: boolean;
  ghost?: Sprite;
}

interface Body {
  def: Formation;
  role: Role;
  states: Resolved[];
  fallsAt: number[];
  figs: Figure[];
  rows: number;
  state: FormationState;
  ghostTint: number;
}

interface Tree {
  u: Unit;
  halfWidth: number;
  top: number;
  see: number;
  seeTo: number;
}

const SCATTER_BLOCK = 9;
const SCATTER_LAYOUT = 10;

export class Formations {
  private bodies: Body[] = [];
  private trees: Tree[] = [];
  private shells: { t: number; x: number; z: number }[] = [];
  private seeT = 0;
  private volley = 1;

  constructor(private view: MapView, campaign: Campaign, stageIds: readonly string[]) {
    const rnd = seeded(777);
    for (const def of view.map.formations ?? []) {
      const role = campaign.roles[def.sprite];
      const cols = def.cols ?? 1;
      const rows = Math.ceil(def.count / cols);
      const fallsAt: number[] = [];
      for (const [id, list] of Object.entries(def.falls ?? {})) {
        for (const i of list) fallsAt[i] = stageIds.indexOf(id);
      }
      const figs: Figure[] = [];
      for (let i = 0; i < def.count; i++) {
        const a = rnd() * Math.PI * 2, m = 0.3 + rnd() * 0.7;
        const scatter: Pt = [Math.cos(a) * m, Math.sin(a) * m];
        const jitter: Pt = [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3];
        const u = view.add(def.sprite, 0, 0, { fps: role.fps });
        if (!u) continue;
        const fig: Figure = Object.assign(u, {
          i, col: i % cols, row: Math.floor(i / cols), scatter, jitter,
          timer: Math.random() * 4, from: [0, 0] as Pt, to: [0, 0] as Pt, T: 0, mt: 0,
          dead: false, fired: false, alphaTo: 1, occluded: false,
        });
        figs.push(fig);
        view.movers.add(fig);
      }
      const side = hexToNumber(campaign.sides[def.side]?.color ?? "#ffffff");
      this.bodies.push({
        def, role, figs, rows, fallsAt, state: "idle",
        states: resolve(def, stageIds),
        ghostTint: mixColor(side, 0xffffff, 0.45),
      });
    }

    const kinds = new Set(view.map.seeThrough ?? []);
    for (const u of view.scenery) {
      if (!kinds.has(u.type)) continue;
      const [w, h] = u.sheet.size;
      this.trees.push({ u, halfWidth: w * 0.15, top: h * u.sheet.anchor[1] * 0.92, see: 1, seeTo: 1 });
    }
  }

  /** Something moved, fired or faded on the last tick. */
  busy = false;

  /** Moves every formation towards its place at step `s` (an index into this map's steps). */
  apply(s: number, instant: boolean, volley = 1) {
    this.volley = volley;
    for (const b of this.bodies) {
      const st = b.states[s];
      const targets = b.figs.map((fig) => {
        const at = b.fallsAt[fig.i];
        return this.slot(b, fig, at !== undefined && s >= at ? at : s);
      });
      let far = 0;
      b.figs.forEach((fig, i) => (far = Math.max(far, Math.hypot(targets[i][0] - fig.x, targets[i][1] - fig.z))));
      const pace = b.role.speed * (st.state === "rout" ? 1.6 : st.state === "charge" ? 1.5 : 1);
      const T = instant ? 0 : clamp(far / pace, 0.01, 7);
      b.figs.forEach((fig, i) => {
        const at = b.fallsAt[fig.i];
        fig.from = [fig.x, fig.z];
        fig.to = targets[i];
        fig.T = T * (0.85 + Math.random() * 0.15);
        fig.mt = 0;
        fig.dead = at !== undefined && s >= at;
        if (!fig.dead && fig.anim === "die") fig.anim = "idle";
        if (fig.dead && instant) {
          fig.anim = "die";
          fig.t = 99;
        }
        fig.alphaTo = st.state === "rout" ? 0 : 1;
        if (instant) {
          [fig.x, fig.z] = fig.to;
          fig.h = this.view.heightAt(fig.x, fig.z);
          fig.alpha = fig.alphaTo;
        }
      });
      b.state = st.state;
    }
  }

  tick(dt: number) {
    const view = this.view;
    let busy = this.shells.length > 0;
    for (const b of this.bodies) {
      const { role, def } = b;
      for (const fig of b.figs) {
        fig.t += dt;
        if (fig.mt < fig.T) {
          fig.mt += dt;
          const k = clamp(fig.mt / fig.T, 0, 1);
          const vx = fig.to[0] - fig.from[0], vz = fig.to[1] - fig.from[1];
          fig.x = fig.from[0] + vx * k;
          fig.z = fig.from[1] + vz * k;
          fig.h = view.heightAt(fig.x, fig.z);
          if (Math.hypot(vx, vz) > 0.4 && role.turns) {
            fig.dir = headingOf(vx, vz);
            if (fig.anim !== role.gait && fig.sheet.body[role.gait]) {
              fig.anim = role.gait;
              fig.t = Math.random();
            }
          }
        } else if (fig.dead) {
          if (fig.anim !== "die") {
            fig.anim = "die";
            fig.t = 0;
            fig.fps = 9;
          }
        } else {
          if (fig.anim === "walk" || fig.anim === "gallop") {
            fig.anim = "idle";
            fig.t = 0;
          }
          if (b.state !== "rout") fig.dir = headingOf(...sub(view.toM(def.face), [fig.x, fig.z]));
          this.fire(b, fig, dt);
        }
        const moving = fig.mt < fig.T;
        const want = moving && b.state === "rout" ? 1 - clamp(fig.mt / fig.T - 0.6, 0, 0.4) * 2.5 : fig.alphaTo;
        fig.alpha = fig.dead ? 1 : lerp(fig.alpha, want, Math.min(1, dt * 3));
        busy ||= moving || fig.anim === "fire" || (!fig.dead && Math.abs(fig.alpha - want) > 0.01) ||
          (fig.anim === "die" && fig.t * fig.fps < fig.sheet.anims.die);
      }
    }
    this.busy = busy;
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const p = this.shells[i];
      p.t -= dt;
      if (p.t > 0) continue;
      view.puff(p.x, p.z, view.heightAt(p.x, p.z), true, true);
      this.shells.splice(i, 1);
    }
    this.seeT -= dt;
    if (this.seeT <= 0) {
      this.seeT = 0.2;
      this.seeThrough();
    }
    for (const t of this.trees) {
      if (t.see === t.seeTo) continue;
      t.see = Math.abs(t.see - t.seeTo) < 0.01 ? t.seeTo : lerp(t.see, t.seeTo, Math.min(1, dt * 6));
      t.u.see = t.see;
      view.refade(t.u);
    }
  }

  /** After the figures are drawn: a tinted ghost for each one standing behind a tree. */
  drawGhosts() {
    for (const b of this.bodies) {
      for (const fig of b.figs) {
        if (fig.occluded && fig.alpha > 0.3) {
          if (!fig.ghost) {
            fig.ghost = new Sprite();
            fig.ghost.anchor.copyFrom(fig.sp.anchor);
            fig.ghost.scale.copyFrom(fig.sp.scale);
            fig.ghost.tint = b.ghostTint;
            this.view.ghosts.addChild(fig.ghost);
          }
          fig.ghost.visible = true;
          fig.ghost.texture = fig.sp.texture;
          fig.ghost.position.copyFrom(fig.sp.position);
          fig.ghost.alpha = 0.62 * fig.alpha * this.view.edge(fig.x, fig.z);
        } else if (fig.ghost) fig.ghost.visible = false;
      }
    }
  }

  /** The centre of a formation's living figures, lifted for a label. */
  anchor(id: string): [number, number, number] | null {
    const b = this.bodies.find((q) => q.def.id === id);
    if (!b) return null;
    let x = 0, z = 0, n = 0;
    for (const fig of b.figs) {
      if (fig.dead) continue;
      x += fig.x;
      z += fig.z;
      n++;
    }
    return n ? [x / n, z / n, 2.2] : null;
  }

  /** Where a formation stands once step `s` is reached: its block centre, or the middle of its layout. */
  centre(id: string, s: number): Pt | null {
    const b = this.bodies.find((q) => q.def.id === id);
    if (!b) return null;
    const st = b.states[s];
    if (!st.layout) return this.view.toM(st.at);
    const pts = b.def.layouts![st.layout].map((km) => this.view.toM([km[0] + st.at[0], km[1] + st.at[1]]));
    return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  }

  *dots(): Generator<[string, number, number]> {
    for (const b of this.bodies) {
      for (const fig of b.figs) if (fig.alpha >= 0.2) yield [b.def.side, fig.x, fig.z];
    }
  }

  private fire(b: Body, fig: Figure, dt: number) {
    const m = b.role.muzzle;
    if (b.state !== "fire" || !m || !fig.sheet.body.fire) return;
    fig.timer -= dt * this.volley;
    if (fig.timer <= 0 && fig.anim === "idle") {
      fig.anim = "fire";
      fig.t = 0;
      fig.fired = false;
      fig.timer = m.reload + Math.random() * 4;
    }
    if (fig.anim !== "fire") return;
    if (!fig.fired && fig.t * fig.fps >= m.frame) {
      fig.fired = true;
      const [hx, hz] = headingVector(fig.dir);
      const x = fig.x + hx * m.reach, z = fig.z + hz * m.reach;
      this.view.puff(x, z, m.height + this.view.heightAt(fig.x, fig.z), m.big, false);
      const shells = b.def.shellsAt;
      if (m.big && shells) {
        const r = Math.random;
        const [tx, tz] = this.view.toM([
          shells.at[0] + (r() - 0.5) * shells.spread[0],
          shells.at[1] + (r() - 0.5) * shells.spread[1],
        ]);
        this.shells.push({ t: 0.7 + r() * 0.4, x: tx, z: tz });
      }
    }
    if (fig.t * fig.fps >= fig.sheet.anims.fire) {
      fig.anim = "idle";
      fig.t = 0;
    }
  }

  private slot(b: Body, fig: Figure, s: number): Pt {
    const st = b.states[s];
    const toM = this.view.toM;
    if (st.layout) {
      const base = toM(b.def.layouts![st.layout][fig.i]);
      const [ox, oz] = sub(toM(st.at), toM([0, 0]));
      const d = st.disorder * SCATTER_LAYOUT;
      return [base[0] + ox + fig.scatter[0] * d, base[1] + oz + fig.scatter[1] * d];
    }
    const c = toM(st.at);
    let [fx, fz] = sub(toM(b.def.face), c);
    if (st.state === "rout" && s > 0) [fx, fz] = sub(c, toM(b.states[s - 1].at));
    const l = Math.hypot(fx, fz) || 1;
    fx /= l;
    fz /= l;
    const cols = b.def.cols ?? 1;
    const sp = b.role.spacing;
    const u = (fig.col - (cols - 1) / 2) * sp + fig.jitter[0];
    const v = -(fig.row - (b.rows - 1) / 2) * sp * 0.9 + fig.jitter[1];
    const d = st.disorder * SCATTER_BLOCK;
    return [c[0] + fz * u + fx * v + fig.scatter[0] * d, c[1] - fx * u + fz * v + fig.scatter[1] * d];
  }

  private seeThrough() {
    const buckets = new Map<number, Figure[]>();
    for (const b of this.bodies) {
      for (const fig of b.figs) {
        fig.occluded = false;
        if (fig.alpha < 0.3) continue;
        const k = Math.floor(fig.sp.x / 40);
        let list = buckets.get(k);
        if (!list) buckets.set(k, (list = []));
        list.push(fig);
      }
    }
    for (const t of this.trees) {
      const { x: tx, y: ty } = t.u.sp;
      let hit = false;
      for (let k = Math.floor((tx - t.halfWidth) / 40); k <= Math.floor((tx + t.halfWidth) / 40); k++) {
        for (const g of buckets.get(k) ?? []) {
          if (Math.abs(g.sp.x - tx) < t.halfWidth && g.sp.y < ty - 4 && g.sp.y > ty - t.top) {
            hit = true;
            g.occluded = true;
          }
        }
      }
      t.seeTo = hit ? 0.45 : 1;
    }
  }
}

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];

/** Each step's key, carrying the last one forward; before the first key, the first key's place at rest. */
function resolve(def: Formation, stageIds: readonly string[]): Resolved[] {
  const first = stageIds.map((id) => def.keys[id]).find(Boolean) ?? {};
  let cur: Resolved | null = null;
  return stageIds.map((id) => {
    const k = def.keys[id];
    if (k) cur = { at: k.at ?? [0, 0], layout: k.layout, state: k.state ?? "idle", disorder: k.disorder ?? 0 };
    return cur ?? { at: first.at ?? [0, 0], layout: first.layout, state: "idle", disorder: 0 };
  });
}
