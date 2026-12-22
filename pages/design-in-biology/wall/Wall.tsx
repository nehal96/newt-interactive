import {
  type MouseEvent, type PointerEvent, type RefObject, forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef,
  useState,
} from "react";
import { cn } from "@lib/utils";
import { still } from "@lib/spring";
import { type Piece, WALL_PATH, formatYear, restingSharpness, widthFor } from "@lib/designs/design";
import { OUT } from "../Card";
import { Latin } from "../Latin";
import type { Layout, Rect, Tile } from "@lib/designs/layout";
import { MotionButton, type MotionState, MotionVideo, WallMotion } from "../Motion";
import { SharpImage } from "./SharpImage";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const DRAG_THRESHOLD = 5;
// Time for a flick to lose 63% of its speed.
const GLIDE_MS = 325;
const STOP_SPEED = 0.02;
const MAX_SPEED = 3.5;
// Screen pixels kept mounted beyond each edge, or half the width of a narrower screen.
const MARGIN = 320;
// Clear of the floating title and search.
const TOP = 80;
const OPEN_MS = 500;
const CLOSE_MS = 400;
// A stack changing shape: its tile and the ones below it slide to their new places, and the camera re-fits, in this long.
const RESHAPE_MS = 240;
// On a wide screen an open piece keeps some wall around it; a phone has none to spare.
const ROOMY = 0.84;

type Camera = { x: number; y: number; z: number };
type Win = { layout: Layout; rect: Rect; z: number };
type Point = { x: number; y: number };

export type WallHandle = {
  /** Call just before the results change, to animate the change. Without it they swap at once. */
  snapshot: () => void;
  zoomBy: (factor: number) => void;
  /** Where the camera is and how big the view is, for something drawn over the wall in step with it. */
  view: () => Camera & { w: number; h: number };
  tilesIn: (r: Rect) => Tile[];
  /** A wheel turned over something floating on the wall, handled as if over the wall itself. */
  wheel: (e: WheelEvent) => void;
  /** Moves the view by this many screen pixels, as a drag would. */
  panBy: (dx: number, dy: number) => void;
};

type Props = {
  layout: Layout;
  selected: string | null;
  /** Names the tiles and their order. A new layout with the same group only reshapes, so the view stays where it is. */
  group: string;
  /** The floating card, so an open piece can be fitted into the space beside or above it. */
  card: RefObject<HTMLElement | null>;
  /** The card stays open beside the grid, so the grid centres in the space left of it. */
  aside?: boolean;
  step: number;
  /** Where the camera starts instead of home: the spot the homepage's window was showing. */
  start?: { x: number; y: number } | null;
  onOpen: (design: Piece, keyboard: boolean) => void;
  onDismiss: () => void;
  /** A tile is being looked at, so it may be opened next. */
  onLook: (slug: string) => void;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const contains = (a: Rect, b: Rect) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;

const easeOutQuint = (t: number) => 1 - (1 - t) ** 5;

/**
 * A layout with some columns moved up or down, keyed by their x. A reshaping stack changes its column's length, and an
 * endless column repeats at that length, so without this every repeat would slide and the open piece with it.
 */
function nudged(layout: Layout, by: ReadonlyMap<number, number>): Layout {
  if (by.size === 0) return layout;
  const reach = Math.max(...[...by.values()].map(Math.abs));
  const move = (t: Tile): Tile => (by.has(t.x) ? { ...t, y: t.y + by.get(t.x)! } : t);
  return {
    bounds: layout.bounds,
    tilesIn: (r) =>
      layout
        .tilesIn({ x: r.x, y: r.y - reach, w: r.w, h: r.h + 2 * reach })
        .map(move)
        .filter((t) => t.y < r.y + r.h && t.y + t.h > r.y),
    find: (slug) => {
      const t = layout.find(slug);
      return t && move(t);
    },
  };
}

// Quick off the mark, then a long settle.
const ease = (t: number) => {
  const u = t ** 0.65;
  return u * u * u * (u * (6 * u - 15) + 10);
};

type TileProps = {
  tile: Tile;
  px: number;
  state: "rest" | "open" | "dim";
  delay: number | null;
  /** In view when it was mounted. */
  near: boolean;
  /** The wall is reshaping around a stack, so the tile slides to its new place and size. */
  moving: boolean;
  onOpen: (tile: Tile, keyboard: boolean) => void;
  onLook: (slug: string) => void;
};

// How far a stack's pieces swing out when it is hovered, before they settle back behind the front one.
const SWING = ["translate(10px, -4px) rotate(4deg)", "translate(-10px, -6px) rotate(-4deg)"];

/** Fans a stack's pieces out and back once, so the front piece is soon alone again. */
function swing(behind: (HTMLElement | null)[]) {
  if (still()) return;
  behind.forEach((el, i) => {
    if (!el || el.getAnimations().length) return;
    el.animate(
      [
        { transform: "none", easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
        { transform: SWING[i], offset: 0.3 },
        { transform: SWING[i], offset: 0.5, easing: "cubic-bezier(0.65, 0, 0.35, 1)" },
        { transform: "none" },
      ],
      { duration: 1000 + 40 * i, delay: 30 * i },
    );
  });
}

/** The pieces to show behind a stack: the next one or two after the piece in front, wrapping round. */
function behindOf(members: Piece[], front: string) {
  if (members.length < 2) return [];
  const at = Math.max(0, members.findIndex((m) => m.slug === front));
  return [1, 2].slice(0, members.length > 2 ? 2 : 1).map((k) => members[(at + k) % members.length]);
}

const TileView = memo(
  function TileView({ tile, px, state, delay, near, moving, onOpen, onLook }: TileProps) {
    const { design } = tile;
    // A stack mounted off screen loads the pieces behind it only once someone looks.
    const [peeked, setPeeked] = useState(near);
    const back = useRef<(HTMLElement | null)[]>([]);
    const look = () => {
      setPeeked(true);
      onLook(design.slug);
      if (state === "rest") swing(back.current);
    };
    const behind = design.members ? behindOf(design.members, design.slug) : [];
    // Must last RESHAPE_MS, or the tiles below an open stack arrive before or after it does.
    const slide = moving && "duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)]";
    const open = (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onOpen(tile, e.detail === 0);
    };
    const rest = state === "rest";
    const playing = state === "open" && design.video;
    const [motion, setMotion] = useState<MotionState>("loading");
    const wrapper = useRef<HTMLDivElement>(null);
    useEffect(() => {
      if (!playing) setMotion("loading");
    }, [playing]);
    return (
      <div
        ref={wrapper}
        data-slug={design.slug}
        data-key={tile.key}
        className={cn("absolute left-0 top-0 transition-opacity duration-500", slide && cn("transition-[opacity,transform]", slide), state === "dim" && "opacity-25")}
        style={{ width: tile.w, transform: `translate(${tile.x}px, ${tile.y}px)` }}
      >
        <a
          href={`${WALL_PATH}/${design.slug}`}
          onClick={open}
          onPointerEnter={(e) => e.pointerType === "mouse" && look()}
          onFocus={look}
          draggable={false}
          className={cn(
            "group block cursor-[inherit] outline-none motion-safe:[&[data-intro]]:animate-in motion-safe:[&[data-intro]]:fade-in motion-safe:[&[data-intro]]:zoom-in-[.96]",
            state === "open" && "cursor-zoom-out",
          )}
          data-intro={delay === null ? undefined : ""}
          style={delay === null ? undefined : { animationDuration: "320ms", animationDelay: `${delay}ms`, animationFillMode: "backwards" }}
        >
          <span
            className={cn(
              "relative isolate block ring-ink-900 ring-offset-4 ring-offset-paper transition-transform duration-300 ease-out group-focus-visible:ring-2",
              rest && "motion-safe:[@media(hover:hover)]:group-hover:-translate-y-1",
              slide && state !== "open" && cn("transition-[transform,height]", slide),
            )}
            style={{ height: tile.h }}
          >
            {behind.map((b, i) => (
              <span
                key={b.slug}
                ref={(el) => {
                  back.current[i] = el;
                }}
                aria-hidden
                className="absolute inset-0 overflow-hidden shadow-[0_0_0_1px_rgba(26,24,37,.08)]"
                style={{ zIndex: -1 - i, background: b.image.color }}
              >
                {peeked && <SharpImage image={b.image} px={Math.min(px, 640)} alt="" near={false} fill />}
              </span>
            ))}
            <SharpImage key={design.image.base} image={design.image} px={px} alt={design.title} near={near} fill />
            {playing && <MotionVideo key={design.video} src={design.video!} onState={setMotion} />}
            {rest && design.video && <WallMotion key={design.video} src={design.video} />}
          </span>
          {rest && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-full flex gap-x-2 pt-1.5 font-ui text-xs opacity-0 transition-opacity duration-200 group-focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
            >
              <span className="truncate text-ink-900">{design.count ? design.series : <Latin names={design.latin ?? []}>{design.title}</Latin>}</span>
              <span className="ml-auto whitespace-nowrap tabular-nums text-ink-500">{design.count ? `${design.count} pieces` : formatYear(design)}</span>
            </span>
          )}
        </a>
        {playing && <MotionButton state={motion} tile={wrapper.current} />}
      </div>
    );
  },
  (a, b) =>
    a.tile.key === b.tile.key && a.tile.x === b.tile.x && a.tile.y === b.tile.y && a.tile.w === b.tile.w && a.tile.h === b.tile.h &&
    a.tile.design === b.tile.design && a.px === b.px && a.state === b.state && a.delay === b.delay &&
    a.moving === b.moving && a.onOpen === b.onOpen && a.onLook === b.onLook,
);

export const Wall = forwardRef<WallHandle, Props>(function Wall({ layout, selected, group, card, aside = false, step, start = null, onOpen, onDismiss, onLook }, ref) {
  const asideRef = useRef(aside);
  asideRef.current = aside;
  const view = useRef<HTMLDivElement>(null);
  // Holds the layer, so the whole wall can be copied and faded without touching the camera's transform.
  const stage = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const size = useRef({ w: 0, h: 0 });
  const cam = useRef<Camera>({ x: 0, y: 0, z: 1 });
  const winRef = useRef<Win>();
  const [win, setWin] = useState<Win>();
  const [intro, setIntro] = useState(!start);
  const layoutRef = useRef(layout);
  // The layout as given, before any column is nudged to keep an open piece still.
  const given = useRef(layout);
  const nudges = useRef(new Map<number, number>());
  const frame = useRef(0);
  // Lands an animation that is cut short where it was headed.
  const finish = useRef<() => void>();
  const moved = useRef(false);
  const beforeSearch = useRef<Camera>();
  const beforeOpen = useRef<Camera>();
  // The view was moved by hand since the piece opened, so closing shouldn't drag it back.
  const touched = useRef(false);
  const clicked = useRef<Tile>();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const groupRef = useRef(group);
  const [moving, setMoving] = useState(false);
  const settled = useRef<ReturnType<typeof setTimeout>>();
  const openTile = useRef<Tile>();
  // Where on screen, and at what zoom, the open piece was last fitted.
  const aim = useRef<Camera>();
  const snap = useRef<{ ghost: HTMLElement; from: Layout }>();

  // Moves the layer, and remounts tiles only when the view leaves the mounted rectangle.
  const apply = useCallback((next: Camera) => {
    const { w, h } = size.current;
    const b = layoutRef.current.bounds;
    const z = clamp(next.z, MIN_ZOOM, MAX_ZOOM);
    // A third of a screen past the edge, so a piece at the edge can still be centred beside the card.
    const c = {
      x: b ? clamp(next.x, b.x - w / 3 / z, b.x + b.w + w / 3 / z) : next.x,
      y: b ? clamp(next.y, b.y - h / 3 / z, b.y + b.h + h / 3 / z) : next.y,
      z,
    };
    cam.current = c;
    if (layer.current) {
      layer.current.style.transform = `translate3d(${w / 2 - c.x * z}px, ${h / 2 - c.y * z}px, 0) scale(${z})`;
      layer.current.style.setProperty("--z", String(z));
    }
    const seen = (pad: number): Rect => ({
      x: c.x - (w / 2 + pad) / z, y: c.y - (h / 2 + pad) / z, w: (w + 2 * pad) / z, h: (h + 2 * pad) / z,
    });
    const margin = Math.min(MARGIN, w / 2);
    const cur = winRef.current;
    if (cur?.layout === layoutRef.current && contains(cur.rect, seen(margin / 4)) && Math.abs(Math.log2(z / cur.z)) < 0.4) return;
    winRef.current = { layout: layoutRef.current, rect: seen(margin), z };
    setWin(winRef.current);
  }, []);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    finish.current?.();
    finish.current = undefined;
  }, []);

  const glideTo = useCallback(
    (to: Camera, ms = 260) => {
      stop();
      if (still()) return apply(to);
      const from = cam.current;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        const e = 1 - (1 - t) ** 3;
        apply({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, z: from.z + (to.z - from.z) * e });
        if (t < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [apply, stop],
  );

  const toScreen = useCallback((p: Point): Point => {
    const c = cam.current;
    return { x: (p.x - c.x) * c.z + size.current.w / 2, y: (p.y - c.y) * c.z + size.current.h / 2 };
  }, []);

  // Grows or shrinks the view while one tile's centre travels in a straight line to `to` on screen.
  const glideTile = useCallback(
    (tile: Tile, to: Point, z: number, ms = OPEN_MS) => {
      stop();
      const p = { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 };
      const from = toScreen(p);
      const startZ = cam.current.z;
      const at = (e: number) => {
        const now = startZ * (z / startZ) ** e;
        const s = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
        apply({ x: p.x - (s.x - size.current.w / 2) / now, y: p.y - (s.y - size.current.h / 2) / now, z: now });
      };
      if (still() || ms === 0) return at(1);
      const start = performance.now();
      const tick = (now: number) => {
        const t = clamp((now - start) / ms, 0, 1);
        at(ease(t));
        if (t < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [apply, stop, toScreen],
  );

  /**
   * An open stack changing to a piece of another shape. Its height and the camera move on one clock, so the piece's size
   * and place on screen change steadily from old to new; two separate animations would fight and make it bounce. The
   * top edge, which a reshape keeps still in the world, travels to `top` on screen.
   */
  const reshapeTo = useCallback(
    (from: Tile, to: Tile, top: Point, z: number) => {
      stop();
      const el = layer.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(to.key)}"] span.isolate`);
      const c = cam.current;
      const start = { top: toScreen({ x: from.x + from.w / 2, y: from.y }), h: from.h * c.z };
      const end = { top, h: to.h * z };
      let written = "";
      const at = (e: number) => {
        const world = from.h + (to.h - from.h) * e;
        const screen = start.h + (end.h - start.h) * e;
        const now = screen / world;
        const sx = start.top.x + (end.top.x - start.top.x) * e;
        const sy = start.top.y + (end.top.y - start.top.y) * e;
        if (el) el.style.height = written = `${world}px`;
        apply({ x: to.x + to.w / 2 - (sx - size.current.w / 2) / now, y: to.y - (sy - size.current.h / 2) / now, z: now });
      };
      if (still()) return at(1);
      // The tiles re-render once more before the frame is drawn and would set the new height, so the start is set again
      // after that.
      at(0);
      // A height a render has set since stands.
      const done = () => el && el.style.height === written && (el.style.height = `${to.h}px`);
      finish.current = done;
      // The clock starts on the first frame drawn, so a slow render after the click can't eat the animation.
      let begin: number | undefined;
      queueMicrotask(() => begin === undefined && finish.current === done && at(0));
      const tick = (t: number) => {
        begin ??= t;
        const p = clamp((t - begin) / RESHAPE_MS, 0, 1);
        at(easeOutQuint(p));
        if (p < 1) frame.current = requestAnimationFrame(tick);
        else finish.current = undefined;
      };
      frame.current = requestAnimationFrame(tick);
    },
    [apply, stop, toScreen],
  );

  // The part of the screen that nothing floats over.
  const free = useCallback((): Rect => {
    const { w, h } = size.current;
    const c = card.current;
    if (w < 768) return { x: 16, y: TOP, w: w - 32, h: h - TOP - 16 - (c?.offsetHeight ?? 0) };
    return { x: 32, y: TOP, w: w - 64 - (c ? c.offsetWidth + 16 : 0), h: h - 2 * TOP };
  }, [card]);

  // As large as the free space allows, but never past the file's own pixels.
  const fit = useCallback(
    (tile: Tile) => {
      const f = free();
      const room = size.current.w < 768 ? 1 : ROOMY;
      const z = Math.min((f.w * room) / tile.w, (f.h * room) / tile.h, tile.design.image.width / tile.w, MAX_ZOOM);
      return { x: f.x + f.w / 2, y: f.y + f.h / 2, z };
    },
    [free],
  );

  // Keeps the world point under `at` (screen, relative to the view) where it is.
  const zoomAt = useCallback((at: Point, z: number): Camera => {
    const c = cam.current;
    const next = clamp(z, MIN_ZOOM, MAX_ZOOM);
    const dx = at.x - size.current.w / 2;
    const dy = at.y - size.current.h / 2;
    return { x: c.x + dx / c.z - dx / next, y: c.y + dy / c.z - dy / next, z: next };
  }, []);

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = view.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  useImperativeHandle(
    ref,
    () => ({
      view: () => ({ ...cam.current, ...size.current }),
      tilesIn: (r) => layoutRef.current.tilesIn(r),
      wheel: (e) => view.current?.dispatchEvent(new WheelEvent(e.type, e)),
      panBy: (dx, dy) => {
        stop();
        touched.current = true;
        const c = cam.current;
        apply({ ...c, x: c.x + dx / c.z, y: c.y + dy / c.z });
      },
      zoomBy: (factor) => {
        const { w, h } = size.current;
        glideTo(zoomAt({ x: w / 2, y: h / 2 }, cam.current.z * factor));
      },
      snapshot: () => {
        if (!stage.current) return;
        const ghost = stage.current.cloneNode(true) as HTMLElement;
        ghost.style.opacity = getComputedStyle(stage.current).opacity;
        ghost.style.pointerEvents = "none";
        // A copied element restarts its CSS animations, which would blank every image for a moment.
        ghost.querySelectorAll<HTMLElement>("img, a").forEach((el) => (el.style.animation = "none"));
        ghost.querySelectorAll("video").forEach((v) => v.remove());
        ghost.setAttribute("aria-hidden", "true");
        ghost.inert = true;
        ghost.dataset.ghost = "";
        const taken = { ghost, from: layoutRef.current };
        snap.current = taken;
        // A change that kept the same results never uses it, and a stale one must not play later.
        setTimeout(() => snap.current === taken && (snap.current = undefined), 100);
      },
    }),
    [glideTo, zoomAt],
  );

  const home = useCallback(
    (l: Layout): Camera => {
      if (!l.bounds) return { x: 0, y: 0, z: 1 };
      const { w, h } = size.current;
      const { y, h: tall } = l.bounds;
      if (!asideRef.current) return { x: 0, y: tall + 2 * TOP <= h ? y + tall / 2 : y + h / 2 - TOP, z: 1 };
      const f = free();
      return { x: w / 2 - (f.x + f.w / 2), y: tall <= f.h ? y + tall / 2 + h / 2 - (f.y + f.h / 2) : y + h / 2 - f.y, z: 1 };
    },
    [free],
  );

  useLayoutEffect(() => {
    const el = view.current!;
    const first = size.current.w === 0;
    size.current = { w: el.clientWidth, h: el.clientHeight };
    const previous = layoutRef.current;
    const same = given.current === layout;
    given.current = layout;
    const reshape = groupRef.current === group;
    groupRef.current = group;
    if (!reshape || first) nudges.current = new Map();
    layoutRef.current = nudged(layout, nudges.current);
    if (first) {
      stop();
      return apply(start && !layout.bounds ? { ...start, z: 1 } : home(layoutRef.current));
    }
    if (same) return;
    if (reshape) {
      // Keep the open piece exactly where it was: move its column by however far the new layout put it.
      const open = openTile.current;
      const now = open && layout.tilesIn({ x: open.x, y: open.y - 20000, w: open.w, h: 40000 }).find((t) => t.key === open.key);
      if (open && now) {
        const was = nudges.current.get(open.x) ?? 0;
        const by = open.y - (now.y + was);
        if (by) {
          nudges.current = new Map(nudges.current).set(open.x, was + by);
          layoutRef.current = nudged(layout, nudges.current);
        }
      }
      // Same tiles, one stack a new shape: stay put and let the tiles slide. Any camera move comes from the open piece.
      if (!still()) {
        setMoving(true);
        clearTimeout(settled.current);
        settled.current = setTimeout(() => setMoving(false), RESHAPE_MS + 50);
      }
      winRef.current = undefined;
      return apply(cam.current);
    }
    stop();
    if (!previous.bounds && layout.bounds) beforeSearch.current = beforeOpen.current ?? cam.current;
    beforeOpen.current = undefined;
    const back = previous.bounds && !layout.bounds ? beforeSearch.current : undefined;
    apply(back ?? home(layoutRef.current));
  }, [layout, group, apply, stop, home, start]);

  const arrived = useRef(false);
  useLayoutEffect(() => {
    const onArrival = !arrived.current;
    arrived.current = true;

    const close = () => {
      const tile = openTile.current;
      const back = beforeOpen.current;
      openTile.current = undefined;
      beforeOpen.current = undefined;
      aim.current = undefined;
      setOpenKey(null);
      if (!tile || !back) return;
      if (touched.current) glideTo(zoomAt({ x: size.current.w / 2, y: size.current.h / 2 }, back.z), CLOSE_MS);
      else {
        const { w, h } = size.current;
        glideTile(tile, { x: (tile.x + tile.w / 2 - back.x) * back.z + w / 2, y: (tile.y + tile.h / 2 - back.y) * back.z + h / 2 }, back.z, CLOSE_MS);
      }
    };
    if (!selected) return close();

    const c = cam.current;
    const near = layoutRef.current.tilesIn({ x: c.x - 3000, y: c.y - 3000, w: 6000, h: 6000 }).filter((t) => t.design.slug === selected);
    const distance = (t: Tile) => Math.hypot(t.x + t.w / 2 - c.x, t.y + t.h / 2 - c.y);
    const tile =
      clicked.current?.design.slug === selected
        ? clicked.current
        : (near.sort((a, b) => distance(a) - distance(b))[0] ?? layoutRef.current.find(selected));
    clicked.current = undefined;
    if (!tile) return close();
    // Another piece of the stack that is already open: the tile only changes shape, so the camera keeps pace with it.
    const was = openTile.current;
    const reshaping = was?.key === tile.key;
    openTile.current = tile;
    touched.current = false;
    setOpenKey(tile.key);

    const { x, y, z } = fit(tile);
    aim.current = { x, y, z };
    beforeOpen.current ??= onArrival ? { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2, z: 1 } : c;
    if (reshaping && was) return reshapeTo(was, tile, { x, y: y - (tile.h * z) / 2 }, z);
    glideTile(tile, { x, y }, z, onArrival ? 0 : OPEN_MS);
  }, [selected, fit, glideTile, glideTo, zoomAt, reshapeTo]);

  // Re-fits the open piece when the card changes size, as a phone's sheet does when the details arrive.
  useEffect(() => {
    const el = card.current;
    if (!openKey || !el) return;
    const ro = new ResizeObserver(() => {
      const tile = openTile.current;
      const a = aim.current;
      if (!tile || !a || touched.current) return;
      const next = fit(tile);
      if (Math.abs(next.x - a.x) < 1 && Math.abs(next.y - a.y) < 1 && Math.abs(next.z - a.z) < 1e-3) return;
      aim.current = next;
      glideTile(tile, next, next.z);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [openKey, card, fit, glideTile]);

  const openRef = useRef({ onOpen, onDismiss, selected });
  openRef.current = { onOpen, onDismiss, selected };
  const openFrom = useCallback((tile: Tile, keyboard: boolean) => {
    if (openTile.current?.key === tile.key && openRef.current.selected) return openRef.current.onDismiss();
    clicked.current = tile;
    openRef.current.onOpen(tile.design, keyboard);
  }, []);

  useLayoutEffect(() => {
    const s = snap.current;
    if (!s || !win || !stage.current || !layer.current || win.layout === s.from) return;
    snap.current = undefined;
    view.current!.querySelectorAll("[data-ghost]").forEach((g) => g.remove());
    stage.current.before(s.ghost);
    s.ghost
      .animate([{}, { opacity: 0 }], { duration: 120, easing: OUT, fill: "forwards" })
      .finished.then(() => s.ghost.remove(), () => {});
    if (still()) {
      stage.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: OUT });
      return;
    }
    const { w, h } = size.current;
    const box = view.current!.getBoundingClientRect();
    [...layer.current.querySelectorAll<HTMLElement>("[data-slug]")]
      .map((el) => ({ el: el.firstElementChild as HTMLElement, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom)
      .map(({ el, r }) => ({ el, far: Math.hypot(r.x - box.x + r.width / 2 - w / 2, r.y - box.y) / Math.hypot(w / 2, h) }))
      .forEach(({ el, far }) =>
        el.animate([{ opacity: 0, transform: "translateY(8px) scale(.97)" }, { opacity: 1, transform: "none" }], {
          duration: 280, delay: 50 + Math.min(1, far) * 140, easing: OUT, fill: "backwards",
        }),
      );
  }, [win]);

  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 700);
    const el = view.current!;
    const ro = new ResizeObserver(() => {
      size.current = { w: el.clientWidth, h: el.clientHeight };
      apply(cam.current);
    });
    ro.observe(el);
    return () => {
      clearTimeout(t);
      ro.disconnect();
      stop();
    };
  }, [apply, stop]);

  // React's wheel listener is passive, and these must call preventDefault.
  useEffect(() => {
    const el = view.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      stop();
      touched.current = true;
      const unit = e.deltaMode === 1 ? 16 : 1;
      const c = cam.current;
      if (e.ctrlKey || e.metaKey) apply(zoomAt(local(e), c.z * Math.exp(-clamp(e.deltaY * unit, -60, 60) * 0.01)));
      else {
        const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY];
        apply({ ...c, x: c.x + (dx * unit) / c.z, y: c.y + (dy * unit) / c.z });
      }
    };
    // Safari on the Mac reports a trackpad pinch only this way.
    let startZ = 1;
    const gesture = (e: Event) => {
      e.preventDefault();
      if (pointers.current.size) return;
      const g = e as unknown as { scale: number; clientX: number; clientY: number };
      if (e.type === "gesturestart") startZ = cam.current.z;
      else apply(zoomAt(local(g), startZ * g.scale));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", gesture, { passive: false });
    el.addEventListener("gesturechange", gesture, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", gesture);
      el.removeEventListener("gesturechange", gesture);
    };
  }, [apply, stop, zoomAt]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, aside, [role=dialog]")) return;
      const c = cam.current;
      const { w, h } = size.current;
      const to: Record<string, Camera> = {
        ArrowLeft: { ...c, x: c.x - step }, ArrowRight: { ...c, x: c.x + step },
        ArrowUp: { ...c, y: c.y - step }, ArrowDown: { ...c, y: c.y + step },
        "+": zoomAt({ x: w / 2, y: h / 2 }, c.z * 1.3), "=": zoomAt({ x: w / 2, y: h / 2 }, c.z * 1.3),
        "-": zoomAt({ x: w / 2, y: h / 2 }, c.z / 1.3), "0": zoomAt({ x: w / 2, y: h / 2 }, 1),
      };
      if (!to[e.key]) return;
      e.preventDefault();
      touched.current = true;
      glideTo(to[e.key]);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [glideTo, step, zoomAt]);

  const pointers = useRef(new Map<number, Point>());
  const trail = useRef<(Point & { t: number })[]>([]);

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    stop();
    pointers.current.set(e.pointerId, local(e));
    trail.current = [];
  };

  const onPointerMove = (e: PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = local(e);
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    if (!moved.current) {
      if (Math.hypot(now.x - before.x, now.y - before.y) < DRAG_THRESHOLD && !others.length) return;
      moved.current = true;
      touched.current = true;
      // Only once it is a drag: capturing on press would take the click away from the tile.
      view.current!.setPointerCapture(e.pointerId);
      view.current!.dataset.dragging = "";
    }
    pointers.current.set(e.pointerId, now);
    const c = cam.current;
    if (others.length) {
      const o = others[0];
      const was = { x: (before.x + o.x) / 2, y: (before.y + o.y) / 2 };
      const is = { x: (now.x + o.x) / 2, y: (now.y + o.y) / 2 };
      const ratio = Math.hypot(now.x - o.x, now.y - o.y) / Math.max(1, Math.hypot(before.x - o.x, before.y - o.y));
      const zoomed = zoomAt(was, c.z * ratio);
      apply({ ...zoomed, x: zoomed.x - (is.x - was.x) / zoomed.z, y: zoomed.y - (is.y - was.y) / zoomed.z });
      return;
    }
    apply({ ...c, x: c.x - (now.x - before.x) / c.z, y: c.y - (now.y - before.y) / c.z });
    trail.current = [...trail.current.filter((p) => e.timeStamp - p.t < 90), { ...now, t: e.timeStamp }];
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size) {
      trail.current = [];
      return;
    }
    delete view.current!.dataset.dragging;
    const points = trail.current.filter((p) => e.timeStamp - p.t < 90);
    const [a, b] = [points[0], points[points.length - 1]];
    if (!a || b.t === a.t || still()) return;
    const [dx, dy, dt] = [b.x - a.x, b.y - a.y, b.t - a.t];
    const limit = Math.min(1, (MAX_SPEED * dt) / Math.max(1, Math.hypot(dx, dy)));
    let vx = (dx / dt) * limit;
    let vy = (dy / dt) * limit;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(40, now - last);
      last = now;
      const c = cam.current;
      apply({ ...c, x: c.x - (vx * dt) / c.z, y: c.y - (vy * dt) / c.z });
      const keep = Math.exp(-dt / GLIDE_MS);
      vx *= keep;
      vy *= keep;
      if (Math.hypot(vx, vy) > STOP_SPEED) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const tiles = win ? win.layout.tilesIn(win.rect) : [];
  const dpr = typeof window === "undefined" ? 1 : Math.min(3, window.devicePixelRatio);
  const resting = restingSharpness();
  const inView = (t: Tile) => {
    const { x, y, z } = cam.current;
    return Math.abs(t.x + t.w / 2 - x) < t.w / 2 + size.current.w / 2 / z && Math.abs(t.y + t.h / 2 - y) < t.h / 2 + size.current.h / 2 / z;
  };
  const introDelay = (t: Tile) => {
    const far = Math.hypot(t.x + t.w / 2 - cam.current.x, t.y + t.h / 2 - cam.current.y);
    return Math.round(Math.min(1, far / Math.max(size.current.w, size.current.h, 1)) * 280);
  };

  return (
    <div
      ref={view}
      // Capture, so a press on something that stops its own pointerdown still ends the last drag.
      onPointerDownCapture={() => pointers.current.size === 0 && (moved.current = false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(e) => {
        // A click from the keyboard is never the end of a drag.
        if (!moved.current || e.detail === 0) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("[data-slug]")) onDismiss();
      }}
      // Focusing a tile past the edge makes the browser scroll this box; undo it and move the camera instead.
      onScroll={(e) => e.currentTarget.scrollTo(0, 0)}
      onFocus={(e) => {
        if (!e.target.matches(":focus-visible")) return;
        const r = e.target.getBoundingClientRect();
        const v = view.current!.getBoundingClientRect();
        const f = free();
        const [x, y] = [r.left - v.left, r.top - v.top];
        if (x >= f.x && x + r.width <= f.x + f.w && y >= f.y && y + r.height <= f.y + f.h) return;
        const c = cam.current;
        glideTo({ ...c, x: c.x + (x + r.width / 2 - f.x - f.w / 2) / c.z, y: c.y + (y + r.height / 2 - f.y - f.h / 2) / c.z });
      }}
      className="absolute inset-0 cursor-grab touch-none select-none overflow-hidden data-[dragging]:cursor-grabbing"
    >
      <div ref={stage} className="absolute inset-0">
        <div ref={layer} className="absolute left-0 top-0 h-0 w-0 origin-top-left">
          {tiles.map((t) => (
            <TileView
              key={t.key}
              tile={t}
              // Faded neighbours stay at their resting sharpness: zooming in shouldn't fetch large files for them.
              px={widthFor(t.design.image, openKey === t.key ? t.w * win!.z * dpr : t.w * (openKey ? Math.min(1, win!.z) : win!.z) * resting)}
              state={openKey === null ? "rest" : openKey === t.key ? "open" : "dim"}
              delay={intro ? introDelay(t) : null}
              near={inView(t)}
              moving={moving}
              onOpen={openFrom}
              onLook={onLook}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
