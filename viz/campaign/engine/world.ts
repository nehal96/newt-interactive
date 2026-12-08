/* One map on screen: its baked ground, sprite layers, scenery, water glints and smoke. */
import {
  AlphaFilter,
  Container,
  Graphics,
  ImageSource,
  Matrix,
  Sprite,
  Texture,
} from "pixi.js";
import { ISO_MATRIX, clamp, iso, projection, smoothstep, type Projection } from "../geometry";
import type { BakedGround, CampaignMap, Km, Pt } from "../types";
import type { Sheet, SpriteBook } from "./sprites";
import type { Textures } from "./textures";

export interface Unit {
  type: string;
  sheet: Sheet;
  sp: Sprite;
  sh: Sprite;
  x: number;
  z: number;
  h: number;
  dir: number;
  anim: string;
  t: number;
  fps: number;
  /** Its own opacity, before fog, edge and see-through. */
  alpha: number;
  /** The product of the three below, kept by `refade`. */
  fade: number;
  /** How far the fog has lifted from it. */
  seen?: number;
  /** Translucent while a figure stands behind it. */
  see?: number;
  /** Stands inside the inset map's ground. */
  field?: boolean;
}

interface Glint {
  s: Sprite;
  t: number;
  life: number;
  x: number;
  z: number;
  sc: number;
}

interface Puff {
  s: Sprite;
  age: number;
  life: number;
  vx: number;
  vy: number;
  s0: number;
  grow: number;
  a: number;
  grav: number;
}

const SHADOW_ALPHA = 0.38;
/** Flat graphics are drawn at this many units per metre, so curves keep enough segments. */
export const FLAT = 16;

export class MapView {
  readonly world = new Container();
  /** Ground space in metres: anything drawn flat on the land. */
  readonly ground = new Container();
  /** Ground space at `FLAT` units per metre. */
  readonly flat = new Container();
  readonly overlay = new Graphics();
  readonly trail = new Graphics();
  readonly arrows = new Graphics();
  readonly units = new Container();
  readonly ghosts = new Container();
  readonly fx = new Container();
  readonly glow = new Container();
  readonly top = new Container();
  readonly proj: Projection;
  readonly scenery: Unit[] = [];
  readonly movers = new Set<Unit>();
  /** Sprite ids the map needs: its scenery plus everything its steps bring on. */
  readonly sprites: Set<string>;

  private shadows = new Container();
  private shadowFilter = new AlphaFilter({ alpha: SHADOW_ALPHA });
  private groundSource: ImageSource;
  private glints: Glint[] = [];
  private puffs: Puff[] = [];
  private heights: Float32Array;
  private hn: number;
  private layerAlpha = 1;
  private fieldFade = 1;
  private campfires: Sprite[] = [];

  constructor(
    readonly map: CampaignMap,
    readonly baked: BakedGround,
    private groundImage: ImageBitmap,
    private book: SpriteBook,
    private tex: Textures,
    private reduced: boolean,
    sprites: Set<string>
  ) {
    this.sprites = sprites;
    this.proj = projection(map.scale, map.origin);
    const ext = baked.extent;

    this.groundSource = new ImageSource({ resource: groundImage, autoGenerateMipmaps: true });
    const g = new Sprite(new Texture({ source: this.groundSource }));
    g.scale.set(1 / baked.ppm);
    g.position.set(-ext, -ext);
    const [a, b, c, d] = ISO_MATRIX;
    this.ground.setFromMatrix(new Matrix(a, b, c, d, 0, 0));
    this.flat.scale.set(1 / FLAT);
    this.flat.addChild(this.overlay, this.trail, this.arrows);
    this.ground.addChild(g, this.flat);

    this.shadows.filters = [this.shadowFilter];
    this.units.sortableChildren = true;
    this.world.addChild(this.ground, this.shadows, this.units, this.ghosts, this.fx, this.glow, this.top);

    this.hn = Math.ceil(ext * 4);
    this.heights = new Float32Array(this.hn * this.hn).fill(NaN);

    const { types, scenery } = baked;
    for (let i = 0; i < scenery.length; i += 4) {
      const u = this.add(types[scenery[i]], scenery[i + 1], scenery[i + 2]);
      if (!u) continue;
      u.dir = scenery[i + 3];
      this.scenery.push(u);
    }
    for (const u of this.scenery) this.draw(u);

    for (const km of map.campfires ?? []) {
      const [x, z] = this.toM(km);
      const s = new Sprite(tex.glow);
      s.anchor.set(0.5);
      s.blendMode = "add";
      s.alpha = 0;
      s.position.set(...iso(x, z, this.heightAt(x, z)));
      this.glow.addChild(s);
      this.campfires.push(s);
    }

    const water = baked.water;
    for (let i = 0; i < map.glints.count && water.length; i++) {
      const s = new Sprite(tex.glint);
      s.anchor.set(0.5);
      s.blendMode = "add";
      this.ground.addChild(s);
      const gl: Glint = { s, t: Math.random() * 4, life: 2 + Math.random() * 2.5, x: 0, z: 0, sc: 1 };
      this.respawn(gl);
      this.glints.push(gl);
    }
  }

  toM = (km: Km): Pt => this.proj.toM(km);

  /** Terrain height in metres, cached on a quarter-metre grid inside the ground. */
  heightAt(x: number, z: number) {
    const ext = this.baked.extent;
    const i = Math.floor((x + ext) * 2), j = Math.floor((z + ext) * 2);
    if (i < 0 || j < 0 || i >= this.hn || j >= this.hn) return this.map.height(x, z);
    const q = j * this.hn + i;
    const h = this.heights[q];
    return h === h ? h : (this.heights[q] = this.map.height((i + 0.5) / 2 - ext, (j + 0.5) / 2 - ext));
  }

  add(type: string, x: number, z: number, o: Partial<Unit> = {}): Unit | null {
    if (!this.book.has(type)) return null;
    const sheet = this.book.get(type);
    const sp = new Sprite();
    const sh = new Sprite();
    sp.anchor.set(sheet.anchor[0], sheet.anchor[1]);
    sh.anchor.copyFrom(sp.anchor);
    sp.scale.set(sheet.scale);
    sh.scale.set(sheet.scale);
    this.units.addChild(sp);
    this.shadows.addChild(sh);
    return {
      type, sheet, sp, sh, x, z,
      h: this.heightAt(x, z),
      dir: 0, anim: "idle", t: Math.random() * 5, fps: 10, alpha: 1, fade: 1,
      ...o,
    };
  }

  /** Recomputes a unit's fade from fog, field and see-through, and redraws it. */
  refade(u: Unit) {
    u.fade = (u.seen ?? 1) * (u.see ?? 1) * (u.field ? this.fieldFade : 1);
    this.draw(u);
  }

  /** Marks the scenery standing on the inset map's ground, given its footprint test. */
  markField(inside: (x: number, z: number) => boolean) {
    for (const u of this.scenery) u.field = inside(u.x, u.z);
  }

  setFieldFade(a: number) {
    if (a === this.fieldFade) return;
    this.fieldFade = a;
    for (const u of this.scenery) if (u.field) this.refade(u);
  }

  remove(u: Unit) {
    u.sp.destroy();
    u.sh.destroy();
    this.movers.delete(u);
  }

  edge(x: number, z: number) {
    if (!this.map.edgeFade) return 1;
    const ext = this.baked.extent;
    return 1 - smoothstep(ext - 10, ext + 4, Math.max(Math.abs(x), Math.abs(z)));
  }

  /** Puts the unit's current frame where it stands. Returns its screen point in map pixels. */
  draw(u: Unit) {
    const { sheet } = u;
    const anim = sheet.body[u.anim] ? u.anim : "idle";
    const n = sheet.anims[anim];
    const dir = sheet.dirs === 1 ? 0 : u.dir;
    const once = anim === "die" || anim === "fire";
    const f = once ? clamp(Math.floor(u.t * u.fps), 0, n - 1) : Math.floor(u.t * u.fps) % n;
    u.sp.texture = sheet.body[anim][dir][f];
    u.sh.texture = sheet.shadow[anim][dir];
    const [px, py] = iso(u.x, u.z, u.h);
    u.sp.position.set(px, py);
    u.sh.position.set(px, py);
    u.sp.zIndex = Math.round(py) + (anim === "die" && f === n - 1 ? -6 : 0);
    const a = u.alpha * u.fade * this.edge(u.x, u.z);
    u.sp.alpha = a;
    u.sh.alpha = a;
    u.sp.visible = u.sh.visible = a > 0.01;
    return u.sp.position;
  }

  /** Opacity of everything standing on the ground; the ground itself stays. */
  setLayerAlpha(a: number) {
    if (a === this.layerAlpha) return;
    this.layerAlpha = a;
    this.units.alpha = this.ghosts.alpha = this.fx.alpha = this.glow.alpha = a;
    this.overlay.alpha = this.trail.alpha = this.arrows.alpha = a;
    this.shadowFilter.alpha = SHADOW_ALPHA * a;
  }

  puff(x: number, z: number, h: number, big: boolean, dirt: boolean) {
    if (this.reduced) return;
    const [px, py] = iso(x, z, h);
    const r = Math.random;
    for (let i = 0; i < (big ? 6 : 2); i++) {
      const s = new Sprite(dirt ? this.tex.dirt : this.tex.smoke);
      s.anchor.set(0.5);
      s.position.set(px + (r() - 0.5) * (big ? 14 : 5), py + (r() - 0.5) * 4);
      s.alpha = 0;
      this.fx.addChild(s);
      this.puffs.push(
        dirt
          ? { s, age: 0, life: 1.4 + r() * 0.6, vx: (r() - 0.5) * 10, vy: -22 - r() * 14, s0: 0.25, grow: 0.5, a: 0.85, grav: 30 }
          : { s, age: 0, life: (big ? 4.5 : 2.6) + r() * 1.5, vx: 7 + r() * 7, vy: -5 - r() * 6, s0: big ? 0.45 : 0.18, grow: big ? 0.9 : 0.45, a: big ? 0.8 : 0.62, grav: 0 }
      );
    }
  }

  /** A slow plume, as from a cooking fire. */
  wisp(at: { x: number; y: number }) {
    if (this.reduced) return;
    const s = new Sprite(this.tex.smoke);
    s.anchor.set(0.5);
    s.position.set(at.x, at.y);
    s.alpha = 0;
    this.fx.addChild(s);
    this.puffs.push({ s, age: 0, life: 3 + Math.random(), vx: 4, vy: -9, s0: 0.12, grow: 0.35, a: 0.5, grav: 0 });
  }

  /** Campfires flicker after dark. */
  lights(clock: number, night: number) {
    this.campfires.forEach((s, i) => {
      s.alpha = night * (0.75 + 0.25 * Math.sin(clock * 6 + i));
      s.scale.set((0.9 + 0.1 * Math.sin(clock * 5 + i * 2)) * 1.1);
    });
  }

  get busy() {
    return this.puffs.length > 0;
  }

  /** Glints and smoke. `seen` dims glints in unexplored water. */
  tick(dt: number, seen?: (x: number, z: number) => number) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        p.s.destroy();
        this.puffs.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.s.scale.set(p.s0 + p.grow * k);
      p.s.alpha = p.a * Math.min(1, p.age * 6) * (1 - k);
    }
    const size = this.map.glints.size / 48;
    for (const gl of this.glints) {
      gl.t += dt;
      if (gl.t > gl.life) {
        gl.t = 0;
        this.respawn(gl);
      }
      gl.z += dt * 0.35;
      gl.s.position.set(gl.x, gl.z);
      gl.s.scale.set(size * gl.sc, (size * gl.sc) / 1.6);
      const k = gl.t / gl.life;
      gl.s.alpha = (this.reduced ? 0.35 : Math.sin(k * Math.PI) ** 2 * 0.55) * (seen ? smoothstep(0.3, 0.7, seen(gl.x, gl.z)) : 1);
    }
  }

  private respawn(gl: Glint) {
    const w = this.baked.water;
    const p = w[Math.floor(Math.random() * w.length)];
    gl.x = p[0];
    gl.z = p[1];
    gl.sc = 0.5 + Math.random() * 0.9;
  }

  destroy() {
    this.world.destroy({ children: true });
    this.groundSource.destroy();
    this.groundImage.close();
    this.shadowFilter.destroy();
  }
}
