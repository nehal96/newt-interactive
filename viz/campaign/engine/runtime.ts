/* The campaign runtime: loads each map as it is needed, runs the steps, the camera, light and weather, and renders only while something moves. */
import { Application, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import {
  clamp,
  easeInOut,
  hexToNumber,
  iso,
  lerp,
  mixColor,
  partial,
  smooth,
  smoothstep,
  uniso,
} from "../geometry";
import type { Anchor, BakedGround, Campaign, CampaignMap, Km, LightName, SheetMeta, Stage } from "../types";
import { Actors } from "./actors";
import { Fog } from "./fog";
import { Formations } from "./formations";
import { Labels } from "./labels";
import { Minimap } from "./minimap";
import { SpriteBook, type Resolution } from "./sprites";
import { makeTextures } from "./textures";
import { FLAT, MapView } from "./world";

export interface StartOptions {
  campaign: Campaign;
  stage: HTMLElement;
  minimap: HTMLCanvasElement;
  /** The text panel: the camera frames the map beside or above it. */
  panel: HTMLElement;
  fonts: { display: string; ui: string };
  initial: number;
  onStatus: (message: string | null) => void;
  /** Aborting it stops a start still in progress. */
  signal: AbortSignal;
}

export interface Engine {
  go(step: number): void;
  dispose(): void;
}

interface Scene {
  map: CampaignMap;
  view: MapView;
  stages: Stage[];
  formations?: Formations;
  actors: Actors;
  fog?: Fog;
  ground: ImageBitmap;
}

const LIGHTS: Record<LightName, [number, number]> = {
  day: [0xffffff, 0],
  night: [0x3a4a7c, 0.78],
  morning: [0xf6dcaa, 0.34],
  storm: [0x6c7783, 0.66],
  clearing: [0x8a929b, 0.38],
  dusk: [0xeab48a, 0.42],
};
const BACKGROUND = 0x1b1813;
const DARK = 0x0d0b08;
const IDLE_HZ = 15;
const BRIDGE_SECONDS = 3.2;
/** Screen pixels kept clear around a framed step's points: up to half a label's width at the sides, and its leader line above. */
const FRAME_PAD_X = 110;
const FRAME_PAD_Y = 48;
const LABEL_ROOM = 56;
/** Below the corner map, on a phone. */
const PHONE_TOP = 86;

export async function start(o: StartOptions): Promise<Engine> {
  const { campaign, fonts } = o;
  const abort = new AbortController();
  const { signal } = abort;
  if (o.signal.aborted) abort.abort();
  o.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const offs: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(
    t: HTMLElement | Window,
    ev: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions
  ) => {
    t.addEventListener(ev, fn as EventListener, opts);
    offs.push(() => t.removeEventListener(ev, fn as EventListener, opts));
  };

  o.onStatus("Loading the map…");
  const manifest: Record<string, SheetMeta> = await (await fetch(`${campaign.sprites}/sprites.json`, { signal })).json();
  const small = Math.min(innerWidth, innerHeight) < 700 || devicePixelRatio < 1.5;
  const res: Resolution = small ? "1x" : "2x";
  const book = new SpriteBook(campaign.sprites, manifest, res, signal);

  const app = new Application();
  await app.init({
    resizeTo: o.stage,
    background: BACKGROUND,
    antialias: true,
    resolution: Math.min(devicePixelRatio || 1, 2),
    autoDensity: true,
    preference: "webgl",
    autoStart: false,
  });
  try {
    signal.throwIfAborted();
    return await run();
  } catch (e) {
    for (const off of offs) off();
    book.destroy();
    app.destroy(true, { children: true });
    throw e;
  }

  async function run(): Promise<Engine> {
    const tex = makeTextures();
    const stages = campaign.stages;
    const mapOf = (id: string) => campaign.maps.find((m) => m.id === id)!;
    const minimap = new Minimap(o.minimap, campaign.sides);

    /* ---- maps ---- */
    const scenes = new Map<string, Promise<Scene>>();
    const spritesFor = (map: CampaignMap, baked: BakedGround) => {
      const ids = new Set(baked.types);
      for (const f of map.formations ?? []) ids.add(f.sprite);
      for (const s of stages) if (s.map === map.id) for (const a of s.actors ?? []) ids.add(a.sprite);
      return ids;
    };
    const open = (id: string, onProgress?: (done: number, of: number) => void) => {
      let p = scenes.get(id);
      if (p) return p;
      p = (async () => {
        const map = mapOf(id);
        const [baked, ground] = await Promise.all([
          fetch(`${map.baked}/ground.json`, { signal }).then((r) => r.json() as Promise<BakedGround>),
          fetch(`${map.baked}/ground.webp`, { signal }).then((r) => r.blob()).then((b) => createImageBitmap(b)),
        ]);
        const ids = spritesFor(map, baked);
        let done = 0;
        await book.acquire(ids, () => onProgress?.(++done, ids.size));
        const view = new MapView(map, baked, ground, book, tex, reduced, ids);
        const own = stages.filter((s) => s.map === id);
        const scene: Scene = {
          map, view, ground,
          stages: own,
          formations: map.formations?.length ? new Formations(view, campaign, own.map((s) => s.id)) : undefined,
          actors: new Actors(view, campaign, tex),
          fog: map.fog ? new Fog(view) : undefined,
        };
        if (map.inset) {
          const { centre, half } = insetFootprint(map, mapOf(map.inset.map), view);
          view.markField((x, z) => Math.abs(x - centre[0]) < half + 0.6 && Math.abs(z - centre[1]) < half + 0.6);
          drawInsetOutline(view, centre, half);
        }
        return scene;
      })();
      scenes.set(id, p);
      p.catch(() => scenes.delete(id));
      return p;
    };
    const close = (scene: Scene) => {
      scenes.delete(scene.map.id);
      scene.actors.clear();
      scene.fog?.destroy();
      scene.view.destroy();
      book.release(scene.view.sprites);
    };

    /* ---- screen layers ---- */
    const worlds = new Container();
    const dark = new Sprite(Texture.WHITE);
    dark.tint = DARK;
    dark.alpha = 0;
    const tint = new Sprite(Texture.WHITE);
    tint.blendMode = "multiply";
    const rainG = new Graphics();
    const flashS = new Sprite(Texture.WHITE);
    flashS.alpha = 0;
    const labels = new Labels(fonts, campaign.sides);
    const fadeS = new Sprite(Texture.WHITE);
    fadeS.tint = DARK;
    fadeS.alpha = 0;
    const note = new Text({
      text: "",
      style: {
        fontFamily: fonts.display,
        fontStyle: "italic",
        fontSize: 20,
        fill: "#f4ecdc",
        stroke: { color: "#120e08", width: 5, join: "round" },
      },
    });
    note.anchor.set(0.5);
    note.alpha = 0;
    app.stage.addChild(worlds, tint, rainG, flashS, labels.layer, fadeS, note);

    /* ---- the first map ---- */
    const first = stages[clamp(o.initial, 0, stages.length - 1)];
    const fontsReady = Promise.race([
      Promise.all([`600 13px ${fonts.ui}`, `italic 16px ${fonts.display}`].map((f) => document.fonts.load(f))),
      new Promise((r) => setTimeout(r, 2500)),
    ]).catch(() => {});
    let current = await open(first.map, (k, n) => o.onStatus(`Preparing sprites ${k} of ${n}`));
    await fontsReady;
    if (signal.aborted) close(current);
    signal.throwIfAborted();
    worlds.addChild(current.view.world);
    minimap.setGround(current.ground, current.view.baked.extent);
    o.stage.appendChild(app.canvas);

    /* ---- camera ---- */
    const cam = { x: 0, y: 0, z: 0.5, fx: 0, fy: 0, fz: 0.5, tx: 0, ty: 0, tz: 0.5, t: 1, dur: 1.8 };
    let userMoved = false;
    /** The open map beside (or, on a phone, above) the panel: its centre, size and the zoom scale for hand-set cameras. */
    const viewport = () => {
      const W = app.screen.width, H = app.screen.height;
      const s = o.stage.getBoundingClientRect(), p = o.panel.getBoundingClientRect();
      if (W < 700) {
        const top = PHONE_TOP, bottom = H - p.height;
        return { fx: W / 2, fy: Math.max(top, (top + bottom) / 2), w: W, h: Math.max(80, bottom - top), k: clamp(W / 1100, 0.5, 1) };
      }
      const left = p.right - s.left + 10;
      return { fx: (left + W) / 2, fy: H / 2, w: W - left, h: H, k: clamp(Math.min(W - left, H * 1.6) / 1000, 0.55, 1.1) };
    };
    /** A camera that shows the step's labels, arrows and frame points inside the open map, with room above for the labels. */
    const framing = (stage: Stage): [number, number, number] | null => {
      const k = current.stages.indexOf(stage);
      const pts: [number, number][] = [];
      const add = (km: Km) => pts.push(iso(...current.view.toM(km)));
      for (const [, at] of stage.labels ?? []) {
        if (typeof at !== "string") add(at);
        else if (at.startsWith("@")) {
          const a = stage.actors?.find((q) => q.id === at.slice(1));
          if (a?.at) add(a.at);
          a?.path?.forEach(add);
        } else {
          const c = current.formations?.centre(at, k);
          if (c) pts.push(iso(c[0], c[1]));
        }
      }
      for (const a of stage.arrows ?? []) a.path.forEach(add);
      stage.frame?.forEach(add);
      if (!pts.length) return null;
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const v = viewport();
      const padX = Math.min(FRAME_PAD_X, v.w * 0.12);
      const z = clamp(Math.min((v.w - 2 * padX) / Math.max(x1 - x0, 1), (v.h - 2 * FRAME_PAD_Y - LABEL_ROOM) / Math.max(y1 - y0, 1)), 0.16, 1.3);
      return [(x0 + x1) / 2, (y0 + y1) / 2 - LABEL_ROOM / 2 / z, z];
    };
    const camGo = (stage: Stage, instant: boolean, dur = 1.8) => {
      let px: number, py: number, z: number;
      const framed = stage.camera ? null : framing(stage);
      if (framed) [px, py, z] = framed;
      else {
        const [e, n, zoom] = stage.camera ?? [...current.map.origin, 0.5];
        [px, py] = iso(...current.view.toM([e, n]));
        z = zoom * viewport().k;
      }
      cam.dur = dur;
      if (instant || reduced) Object.assign(cam, { x: px, y: py, z, t: 1 });
      else Object.assign(cam, { fx: cam.x, fy: cam.y, fz: cam.z, tx: px, ty: py, tz: z, t: 0 });
    };
    const glide = (px: number, py: number) => Object.assign(cam, { fx: cam.x, fy: cam.y, fz: cam.z, tx: px, ty: py, tz: cam.z, t: 0, dur: 1.2 });

    /* ---- the chapter bridge: the inner map nested in the outer one, shrinking into it ---- */
    let bridge: { inner: Scene; t: number; ratio: number; offset: [number, number] } | null = null;
    const placeWorlds = () => {
      const v = viewport();
      const px = v.fx - cam.x * cam.z, py = v.fy - cam.y * cam.z;
      current.view.world.scale.set(cam.z);
      current.view.world.position.set(px, py);
      if (bridge) {
        const w = bridge.inner.view.world;
        w.scale.set(cam.z * bridge.ratio);
        w.position.set(px + bridge.offset[0] * cam.z, py + bridge.offset[1] * cam.z);
      }
    };
    const endBridge = () => {
      if (!bridge) return;
      close(bridge.inner);
      dark.alpha = 0;
      dark.removeFromParent();
      current.view.setLayerAlpha(1);
      current.view.setFieldFade(1);
      current.actors.setFlagAlpha(1);
      bridge = null;
    };

    /* ---- light and weather ---- */
    const light = { cur: LIGHTS.day, from: LIGHTS.day, to: LIGHTS.day, t: 1 };
    const drops = Array.from({ length: 260 }, () => [Math.random(), Math.random(), 0.7 + Math.random() * 0.6]);
    let rain = 0, rainTo = 0, flash = 0;
    const nightness = () =>
      light.to === LIGHTS.night ? light.t : light.from[0] === LIGHTS.night[0] ? 1 - light.t : 0;

    /* ---- steps ---- */
    let at = -1, want = clamp(o.initial, 0, stages.length - 1), arrowT = 1, settling = false;
    let fade: { v: number; to: number; done?: () => void } = { v: 0, to: 0 };
    const fadeTo = (to: number) =>
      new Promise<void>((r) => {
        fade = { v: fade.v, to, done: r };
        if (fade.v === to) r();
      });
    const showNote = (text: string) => {
      note.text = text;
      note.alpha = 1;
      wake();
    };

    const apply = (i: number, instant: boolean, camDur?: number) => {
      const stage = stages[i];
      const k = current.stages.indexOf(stage);
      const prev = at;
      at = i;
      userMoved = false;
      current.formations?.apply(k, instant, stage.volley);
      current.actors.enter(current.stages, k);
      current.fog?.reset(current.stages, k);
      current.fog?.look(stage, []);
      light.from = light.cur;
      light.to = LIGHTS[stage.light];
      light.t = instant ? 1 : 0;
      if (instant) light.cur = light.to;
      if (stage.light === "storm" && prev !== i && !instant && !reduced) flash = 1;
      rainTo = stage.rain ?? 0;
      camGo(stage, instant, camDur);
      labels.set(stage.labels ?? []);
      arrowT = instant || reduced ? 1 : 0;
      drawArrows(stage, arrowT);
      wake();
    };

    const change = async (i: number) => {
      const target = mapOf(stages[i].map);
      endBridge();
      if (target.inset?.map === current.map.id && !reduced) {
        if (!scenes.has(target.id)) showNote(target.chapter);
        const outer = await open(target.id);
        note.alpha = 0;
        const inner = current;
        const ratio = target.scale / inner.map.scale;
        const [ox, oz] = outer.view.toM([inner.map.origin[0] + target.inset.offset[0], inner.map.origin[1] + target.inset.offset[1]]);
        const offset = iso(ox, oz);
        const v = viewport();
        const b = { x: inner.view.world.position.x, y: inner.view.world.position.y, z: cam.z };
        const z = b.z / ratio;
        Object.assign(cam, { z, x: (v.fx - b.x) / z + offset[0], y: (v.fy - b.y) / z + offset[1], t: 1 });
        current = outer;
        worlds.addChildAt(outer.view.world, 0);
        worlds.addChildAt(dark, 1);
        dark.alpha = 1;
        bridge = { inner, t: 0, ratio, offset };
        outer.view.setLayerAlpha(0);
        outer.view.setFieldFade(0);
        minimap.setGround(outer.ground, outer.view.baked.extent);
        apply(i, false, BRIDGE_SECONDS);
        outer.actors.setFlagAlpha(0);
        return;
      }
      labels.clear();
      if (!reduced) await fadeTo(1);
      const loaded = scenes.has(target.id);
      if (!loaded) showNote(target.chapter);
      const next = await open(target.id);
      note.alpha = 0;
      const old = current;
      current = next;
      worlds.removeChildren();
      worlds.addChild(next.view.world);
      close(old);
      minimap.setGround(next.ground, next.view.baked.extent);
      apply(i, true);
      if (!reduced) void fadeTo(0);
    };

    const settle = async () => {
      if (settling) return;
      settling = true;
      try {
        while (at !== want && !signal.aborted) {
          const i = want;
          if (stages[i].map === current.map.id) apply(i, false);
          else await change(i);
          prefetch(i);
        }
      } catch (e) {
        if (!signal.aborted) o.onStatus(`Could not load the map: ${(e as Error).message}`);
      } finally {
        settling = false;
      }
    };

    /** Fetches a neighbouring chapter while the reader is a step or two from it, and lets go of any further away. */
    const prefetch = (i: number) => {
      const near = new Set([current.map.id]);
      for (const j of [i - 1, i + 1, i + 2]) if (stages[j]) near.add(stages[j].map);
      for (const id of near) if (id !== current.map.id) void open(id).catch(() => {});
      for (const [id, p] of scenes) {
        if (near.has(id)) continue;
        p.then((s) => {
          if (s !== current && s !== bridge?.inner && scenes.get(id) === p) close(s);
        }, () => {});
      }
    };

    /* ---- arrows ---- */
    function drawArrows(stage: Stage, k: number) {
      const g = current.view.arrows;
      g.clear();
      const w = current.map.arrowWidth * FLAT;
      for (const a of stage.arrows ?? []) {
        const pts = partial(smooth(a.path.map(current.view.toM), 10), easeInOut(k)).map(([x, z]) => [x * FLAT, z * FLAT]);
        if (pts.length < 2) continue;
        const color = hexToNumber(campaign.sides[a.side]?.color ?? "#ffffff");
        const line = () => {
          g.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        };
        line();
        g.stroke({ width: w * 1.55, color: 0x120e08, alpha: 0.32, cap: "round", join: "round" });
        line();
        g.stroke({ width: w, color, alpha: 0.8, cap: "round", join: "round" });
        const [ex, ez] = pts[pts.length - 1], [bx, bz] = pts[pts.length - 2];
        const l = Math.hypot(ex - bx, ez - bz) || 1, ux = (ex - bx) / l, uz = (ez - bz) / l, hs = w * 2.65;
        g.poly([
          ex + ux * hs * 0.6, ez + uz * hs * 0.6,
          ex - ux * hs * 0.5 - uz * hs * 0.55, ez - uz * hs * 0.5 + ux * hs * 0.55,
          ex - ux * hs * 0.5 + uz * hs * 0.55, ez - uz * hs * 0.5 - ux * hs * 0.55,
        ]).fill({ color, alpha: 0.9 });
      }
    }

    /* ---- labels ---- */
    const anchor = (a: Anchor): [number, number, number] | null => {
      const s = current;
      if (typeof a === "string") {
        if (a.startsWith("@")) return s.actors.anchor(a.slice(1));
        return s.formations?.anchor(a) ?? null;
      }
      const [x, z] = s.view.toM(a);
      if (s.fog && s.fog.seenAt(x, z) <= 0.3) return null;
      return [x, z, s.view.heightAt(x, z)];
    };
    const locate = (a: Anchor) => {
      const p = anchor(a);
      if (!p) return null;
      const w = current.view.world;
      const [px, py] = iso(p[0], p[1], p[2]);
      return { sx: w.position.x + px * cam.z, sy: w.position.y + py * cam.z };
    };

    /* ---- input ---- */
    const pointers = new Map<number, [number, number]>();
    let pinch0 = 0, zoom0 = 1;
    on(o.stage, "pointerdown", (e) => {
      o.stage.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      cam.t = 1;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
        zoom0 = cam.z;
      }
      wake();
    });
    on(o.stage, "pointermove", (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 1) {
        const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
        if (Math.abs(dx) + Math.abs(dy) > 2) userMoved = true;
        cam.x -= dx / cam.z;
        cam.y -= dy / cam.z;
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        cam.z = clamp((zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch0, 0.25, 2.2);
      }
      wake();
    });
    const lift = (e: PointerEvent) => pointers.delete(e.pointerId);
    on(o.stage, "pointerup", lift);
    on(o.stage, "pointercancel", lift);
    on(
      o.stage,
      "wheel",
      (e) => {
        e.preventDefault();
        cam.t = 1;
        userMoved = true;
        cam.z = clamp(cam.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.25, 2.2);
        wake();
      },
      { passive: false }
    );
    on(o.minimap, "pointerdown", (e) => {
      const r = o.minimap.getBoundingClientRect();
      const [x, z] = minimap.fromMini(((e.clientX - r.left) / r.width) * minimap.w, ((e.clientY - r.top) / r.height) * minimap.h);
      userMoved = true;
      glide(...iso(x, z));
      wake();
    });
    const onResize = () => wake();
    app.renderer.on("resize", onResize);

    /* ---- the loop ---- */
    let raf = 0, last = performance.now(), owed = 0, active = true, clock = 0, miniT = 0;
    const wake = () => {
      active = true;
    };

    const update = (dt: number) => {
      clock += dt;
      let busy = pointers.size > 0;
      const W = app.screen.width, H = app.screen.height;

      if (cam.t < 1) {
        cam.t = Math.min(1, cam.t + dt / cam.dur);
        const k = easeInOut(cam.t);
        cam.x = lerp(cam.fx, cam.tx, k);
        cam.y = lerp(cam.fy, cam.ty, k);
        cam.z = Math.exp(lerp(Math.log(cam.fz), Math.log(cam.tz), k));
        busy = true;
      }
      const stage = stages[at];
      if (stage?.follow && !userMoved && cam.t >= 1 && !bridge && fade.v === 0) {
        const p = current.actors.position(stage.follow);
        if (p) {
          const [px, py] = iso(p[0], p[1]);
          const k = Math.min(1, dt * 1.6);
          if (Math.abs(px - cam.x) + Math.abs(py - cam.y) > 0.5) busy = true;
          cam.x = lerp(cam.x, px, k);
          cam.y = lerp(cam.y, py, k);
        }
      }

      if (fade.v !== fade.to) {
        fade.v = fade.to > fade.v ? Math.min(1, fade.v + dt / 0.35) : Math.max(0, fade.v - dt / 0.6);
        busy = true;
        if (fade.v === fade.to) fade.done?.();
      }

      if (bridge) {
        bridge.t = Math.min(1, bridge.t + dt / BRIDGE_SECONDS);
        const t = easeInOut(bridge.t);
        bridge.inner.view.world.alpha = 1 - smoothstep(0.55, 0.9, t);
        dark.alpha = 1 - smoothstep(0.4, 0.8, t);
        current.view.setLayerAlpha(smoothstep(0.5, 0.85, t));
        const field = smoothstep(0.8, 1, t);
        current.view.setFieldFade(field);
        current.actors.setFlagAlpha(field);
        busy = true;
        if (bridge.t >= 1) endBridge();
      }
      placeWorlds();

      const night = nightness();
      for (const s of bridge ? [bridge.inner, current] : [current]) {
        s.formations?.tick(dt);
        const sights = s.actors.tick(dt, clock, night);
        if (s.fog && s === current) {
          s.fog.look(stages[at], sights);
          s.fog.tick(dt);
        }
        s.view.lights(clock, night);
        s.view.tick(dt, s.fog?.seenAt);
        for (const u of s.view.movers) s.view.draw(u);
        s.formations?.drawGhosts();
        busy ||= !!s.formations?.busy || s.actors.busy || s.view.busy;
      }

      if (light.t < 1) {
        light.t = Math.min(1, light.t + dt / 1.5);
        light.cur = [mixColor(light.from[0], light.to[0], light.t), lerp(light.from[1], light.to[1], light.t)];
        busy = true;
      }
      tint.width = W;
      tint.height = H;
      tint.tint = mixColor(0xffffff, light.cur[0], clamp(light.cur[1] / 0.8, 0, 1));
      dark.width = fadeS.width = flashS.width = W;
      dark.height = fadeS.height = flashS.height = H;
      fadeS.alpha = fade.v;
      note.position.set(W / 2, H / 2);

      rain = lerp(rain, rainTo, Math.min(1, dt * 2));
      rainG.clear();
      if (rain > 0.02) {
        busy = true;
        const n = Math.floor(rain * drops.length);
        for (let i = 0; i < n; i++) {
          const [dx, dy, sp] = drops[i];
          const x = ((dx * W + (reduced ? 0 : clock * 60 * sp)) % (W + 40)) - 20;
          const y = ((dy * H + (reduced ? 0 : clock * 700 * sp)) % (H + 40)) - 20;
          rainG.moveTo(x, y).lineTo(x - 4, y + 14);
        }
        rainG.stroke({ width: 1, color: 0xb4c4d8, alpha: 0.5 });
      }
      if (flash > 0) {
        flashS.alpha = flash > 0.6 ? 0.75 : Math.sin(flash * 30) > 0 ? 0.3 : 0;
        flash = Math.max(0, flash - dt * 1.8);
        busy = true;
      } else flashS.alpha = 0;

      if (arrowT < 1 && stage) {
        arrowT = Math.min(1, arrowT + dt / 1.6);
        drawArrows(stage, arrowT);
        busy = true;
      }
      busy = labels.tick(dt, locate, cam.z, !!bridge || fade.v > 0) || busy;

      miniT -= dt;
      if (miniT <= 0 && (busy || active)) {
        miniT = 0.15;
        const corners = ([[0, 0], [W, 0], [W, H], [0, H]] as const).map(([sx, sy]) => {
          const w = current.view.world;
          return uniso((sx - w.position.x) / cam.z, (sy - w.position.y) / cam.z);
        });
        const dots = function* () {
          if (current.formations) yield* current.formations.dots();
          yield* current.actors.dots();
        };
        minimap.draw(dots(), corners, current.fog?.canvas);
      }
      return busy;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      owed += dt;
      if (!active && owed < 1 / IDLE_HZ) return;
      active = update(Math.min(owed, 0.1));
      owed = 0;
      app.render();
    };

    /* ---- start ---- */
    apply(want, true);
    prefetch(want);
    o.onStatus(null);
    raf = requestAnimationFrame(frame);

    return {
      go(step) {
        want = clamp(step, 0, stages.length - 1);
        wake();
        void settle();
      },
      dispose() {
        abort.abort();
        cancelAnimationFrame(raf);
        for (const off of offs) off();
        app.renderer.off("resize", onResize);
        labels.clear();
        if (bridge) close(bridge.inner);
        close(current);
        for (const p of scenes.values()) p.then(close, () => {});
        book.destroy();
        app.destroy(true, { children: true });
      },
    };
    }
  }

  /**
   * Where the inner map's ground sits on the outer map, in the outer map's
   * metres. Both maps turn north up the screen, so the ground stays a square
   * aligned with the outer map's axes.
   */
  function insetFootprint(outer: CampaignMap, inner: CampaignMap, view: MapView) {
    const off = outer.inset!.offset;
    const centre = view.toM([inner.origin[0] + off[0], inner.origin[1] + off[1]]);
    return { centre, half: (inner.extent * outer.scale) / inner.scale };
  }

  /** The inner map's ground, outlined in dashes. */
  function drawInsetOutline(view: MapView, [cx, cz]: [number, number], half: number) {
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sz]) => [
      (cx + sx * half) * FLAT,
      (cz + sz * half) * FLAT,
    ]);
    const g = view.overlay;
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4];
      const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / (1.75 * FLAT));
      for (let k = 0; k < n; k += 2) {
        g.moveTo(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)).lineTo(lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n));
      }
  }
  g.stroke({ width: 0.375 * FLAT, color: 0xfbf3e0, alpha: 0.75, cap: "round" });
}
