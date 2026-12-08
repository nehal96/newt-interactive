/* Sprite sheets, fetched per map and released when no map on screen needs them. */
import { ImageSource, Rectangle, Texture } from "pixi.js";
import type { SheetMeta } from "../types";

export type Resolution = "2x" | "1x";

export interface Sheet {
  /** body[anim][dir][frame] */
  body: Record<string, Texture[][]>;
  /** shadow[anim][dir]: a die shadow is its last frame. */
  shadow: Record<string, Texture[]>;
  anims: Record<string, number>;
  dirs: number;
  anchor: [number, number];
  /** Sprite scale that shows the sheet at the diorama's 24 px per metre. */
  scale: number;
  /** Cell size at display scale. */
  size: [number, number];
}

interface Entry {
  users: number;
  sheet?: Sheet;
  pending?: Promise<void>;
  bitmaps: ImageBitmap[];
  sources: ImageSource[];
}

export class SpriteBook {
  private entries = new Map<string, Entry>();
  private div: number;

  constructor(
    private base: string,
    private meta: Record<string, SheetMeta>,
    private res: Resolution,
    private signal: AbortSignal
  ) {
    this.div = res === "2x" ? 1 : 2;
  }

  has(id: string) {
    return id in this.meta;
  }

  get(id: string): Sheet {
    const sheet = this.entries.get(id)?.sheet;
    if (!sheet) throw new Error(`sprite sheet "${id}" is not loaded`);
    return sheet;
  }

  /** Takes a reference on each sheet, fetching any not yet held. */
  async acquire(ids: Iterable<string>, onSheet?: (id: string) => void) {
    const jobs: Promise<void>[] = [];
    for (const id of new Set(ids)) {
      if (!this.meta[id]) continue;
      let e = this.entries.get(id);
      if (!e) {
        e = { users: 0, bitmaps: [], sources: [] };
        this.entries.set(id, e);
      }
      e.users++;
      if (!e.sheet) e.pending ??= this.load(id, e);
      jobs.push(e.pending ? e.pending.then(() => onSheet?.(id)) : Promise.resolve());
    }
    await Promise.all(jobs);
  }

  release(ids: Iterable<string>) {
    for (const id of new Set(ids)) {
      const e = this.entries.get(id);
      if (!e || --e.users > 0) continue;
      this.free(e);
      this.entries.delete(id);
    }
  }

  destroy() {
    for (const e of this.entries.values()) this.free(e);
    this.entries.clear();
  }

  private free(e: Entry) {
    for (const s of e.sources) s.destroy();
    for (const b of e.bitmaps) b.close();
    e.sources = [];
    e.bitmaps = [];
    e.sheet = undefined;
  }

  private async load(id: string, e: Entry) {
    const m = this.meta[id];
    const urls = Array.from({ length: m.pages }, (_, p) => `${this.base}/${this.res}/${id}-${p}.webp`);
    const bitmaps = await Promise.all(
      urls.map(async (url) => {
        const res = await fetch(url, { signal: this.signal });
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        return createImageBitmap(await res.blob());
      })
    );
    if (this.signal.aborted || e.users === 0) {
      for (const b of bitmaps) b.close();
      e.pending = undefined;
      return;
    }
    e.bitmaps = bitmaps;
    e.sources = bitmaps.map((resource) => new ImageSource({ resource }));
    e.sheet = this.build(m, e.sources);
    e.pending = undefined;
  }

  private build(m: SheetMeta, sources: ImageSource[]): Sheet {
    const d = this.div;
    const [cw, ch] = m.cell;
    const orig = new Rectangle(0, 0, cw / d, ch / d);
    const tex = (i: number) => {
      const f = m.frames.slice(i * 7, i * 7 + 7).map((v, k) => (k === 0 ? v : v / d));
      const [page, x, y, w, h, tx, ty] = f;
      return new Texture({
        source: sources[page],
        frame: new Rectangle(x, y, w, h),
        orig,
        trim: new Rectangle(tx, ty, w, h),
      });
    };
    const body: Sheet["body"] = {};
    const shadow: Sheet["shadow"] = {};
    let i = 0;
    for (const [anim, n] of Object.entries(m.anims)) {
      body[anim] = [];
      for (let dir = 0; dir < m.dirs; dir++) {
        body[anim][dir] = [];
        for (let f = 0; f < n; f++) body[anim][dir].push(tex(i++));
      }
    }
    for (const anim of Object.keys(m.anims)) {
      shadow[anim] = [];
      for (let dir = 0; dir < m.dirs; dir++) shadow[anim].push(tex(i++));
    }
    const scale = 0.5 * d;
    return {
      body,
      shadow,
      anims: m.anims,
      dirs: m.dirs,
      anchor: [m.anchor[0] / cw, m.anchor[1] / ch],
      scale,
      size: [(cw / d) * scale, (ch / d) * scale],
    };
  }
}
