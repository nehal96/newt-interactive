import {
  type MouseEvent, type PointerEvent, type RefObject, forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef,
  useState,
} from "react";
import { cn } from "@lib/utils";
import { type Piece, WALL_PATH, formatYear, widthFor } from "@lib/designs/design";
import type { Layout, Rect, Tile } from "./layout";
import { SharpImage } from "./SharpImage";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const DRAG_THRESHOLD = 5;
// Time for a flick to lose 63% of its speed.
const GLIDE_MS = 325;
const STOP_SPEED = 0.02;
const MAX_SPEED = 3.5;
// Screen pixels kept mounted beyond each edge. Every 100 here is about 15 more tiles and their images.
const MARGIN = 320;
// Clear of the floating title and search.
const TOP = 80;
const OPEN_MS = 500;
const CLOSE_MS = 400;
// On a wide screen an open piece keeps some wall around it; a phone has none to spare.
const ROOMY = 0.84;
const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

type Camera = { x: number; y: number; z: number };
type Win = { layout: Layout; rect: Rect; z: number };
type Point = { x: number; y: number };

export type WallHandle = {
  /** Call just before the results change, to animate the change. Without it they swap at once. */
  snapshot: () => void;
  zoomBy: (factor: number) => void;
};

type Props = {
  layout: Layout;
  selected: string | null;
  /** The floating card, so an open piece can be fitted into the space beside or above it. */
  card: RefObject<HTMLElement | null>;
  step: number;
  onOpen: (design: Piece, keyboard: boolean) => void;
  onDismiss: () => void;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const prefersStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const contains = (a: Rect, b: Rect) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;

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
  onOpen: (tile: Tile, keyboard: boolean) => void;
};

const TileView = memo(
  function TileView({ tile, px, state, delay, near, onOpen }: TileProps) {
    const { design } = tile;
    const open = (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onOpen(tile, e.detail === 0);
    };
    const rest = state === "rest";
    return (
      <div
        data-slug={design.slug}
        className={cn("absolute left-0 top-0 transition-opacity duration-500", state === "dim" && "opacity-25")}
        style={{ width: tile.w, transform: `translate(${tile.x}px, ${tile.y}px)` }}
      >
        <a
          href={`${WALL_PATH}/${design.slug}`}
          onClick={open}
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
              "block ring-ink-900 ring-offset-4 ring-offset-paper transition-transform duration-300 ease-out group-focus-visible:ring-2",
              rest && "motion-safe:[@media(hover:hover)]:group-hover:-translate-y-1",
            )}
          >
            <SharpImage image={design.image} px={px} alt={design.title} near={near} />
          </span>
          {rest && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-full flex gap-x-2 pt-1.5 font-ui text-xs opacity-0 transition-opacity duration-200 group-focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
            >
              <span className="truncate text-ink-900">{design.title}</span>
              <span className="ml-auto whitespace-nowrap tabular-nums text-ink-500">{formatYear(design)}</span>
            </span>
          )}
        </a>
      </div>
    );
  },
  (a, b) =>
    a.tile.key === b.tile.key && a.tile.x === b.tile.x && a.tile.y === b.tile.y && a.tile.w === b.tile.w && a.tile.design === b.tile.design &&
    a.px === b.px && a.state === b.state && a.delay === b.delay && a.onOpen === b.onOpen,
);

export const Wall = forwardRef<WallHandle, Props>(function Wall({ layout, selected, card, step, onOpen, onDismiss }, ref) {
  const view = useRef<HTMLDivElement>(null);
  // Holds the layer, so the whole wall can be copied and faded without touching the camera's transform.
  const stage = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const size = useRef({ w: 0, h: 0 });
  const cam = useRef<Camera>({ x: 0, y: 0, z: 1 });
  const winRef = useRef<Win>();
  const [win, setWin] = useState<Win>();
  const [intro, setIntro] = useState(true);
  const layoutRef = useRef(layout);
  const frame = useRef(0);
  const moved = useRef(false);
  const beforeSearch = useRef<Camera>();
  const beforeOpen = useRef<Camera>();
  // The view was moved by hand since the piece opened, so closing shouldn't drag it back.
  const touched = useRef(false);
  const clicked = useRef<Tile>();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openTile = useRef<Tile>();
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
    if (layer.current) layer.current.style.transform = `translate3d(${w / 2 - c.x * z}px, ${h / 2 - c.y * z}px, 0) scale(${z})`;
    const seen = (pad: number): Rect => ({
      x: c.x - (w / 2 + pad) / z, y: c.y - (h / 2 + pad) / z, w: (w + 2 * pad) / z, h: (h + 2 * pad) / z,
    });
    const cur = winRef.current;
    if (cur?.layout === layoutRef.current && contains(cur.rect, seen(MARGIN / 4)) && Math.abs(Math.log2(z / cur.z)) < 0.4) return;
    winRef.current = { layout: layoutRef.current, rect: seen(MARGIN), z };
    setWin(winRef.current);
  }, []);

  const stop = useCallback(() => cancelAnimationFrame(frame.current), []);

  const glideTo = useCallback(
    (to: Camera, ms = 260) => {
      stop();
      if (prefersStill()) return apply(to);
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
      if (prefersStill() || ms === 0) return at(1);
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

  const home = useCallback((l: Layout): Camera => {
    if (!l.bounds) return { x: 0, y: 0, z: 1 };
    const { h } = size.current;
    const { y, h: tall } = l.bounds;
    return { x: 0, y: tall + 2 * TOP <= h ? y + tall / 2 : y + h / 2 - TOP, z: 1 };
  }, []);

  useLayoutEffect(() => {
    const el = view.current!;
    const first = size.current.w === 0;
    size.current = { w: el.clientWidth, h: el.clientHeight };
    const previous = layoutRef.current;
    layoutRef.current = layout;
    stop();
    if (first) return apply(home(layout));
    if (previous === layout) return;
    if (!previous.bounds && layout.bounds) beforeSearch.current = beforeOpen.current ?? cam.current;
    beforeOpen.current = undefined;
    const back = previous.bounds && !layout.bounds ? beforeSearch.current : undefined;
    apply(back ?? home(layout));
  }, [layout, apply, stop, home]);

  const arrived = useRef(false);
  useLayoutEffect(() => {
    const onArrival = !arrived.current;
    arrived.current = true;

    if (!selected) {
      const tile = openTile.current;
      const back = beforeOpen.current;
      openTile.current = undefined;
      beforeOpen.current = undefined;
      setOpenKey(null);
      if (!tile || !back) return;
      if (touched.current) glideTo(zoomAt({ x: size.current.w / 2, y: size.current.h / 2 }, back.z), CLOSE_MS);
      else {
        const { w, h } = size.current;
        glideTile(tile, { x: (tile.x + tile.w / 2 - back.x) * back.z + w / 2, y: (tile.y + tile.h / 2 - back.y) * back.z + h / 2 }, back.z, CLOSE_MS);
      }
      return;
    }

    const c = cam.current;
    const near = layoutRef.current.tilesIn({ x: c.x - 3000, y: c.y - 3000, w: 6000, h: 6000 }).filter((t) => t.design.slug === selected);
    const distance = (t: Tile) => Math.hypot(t.x + t.w / 2 - c.x, t.y + t.h / 2 - c.y);
    const tile =
      clicked.current?.design.slug === selected
        ? clicked.current
        : (near.sort((a, b) => distance(a) - distance(b))[0] ?? layoutRef.current.find(selected));
    clicked.current = undefined;
    if (!tile) return;
    openTile.current = tile;
    touched.current = false;
    setOpenKey(tile.key);

    const { x, y, z } = fit(tile);
    beforeOpen.current ??= onArrival ? { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2, z: 1 } : c;
    glideTile(tile, { x, y }, z, onArrival ? 0 : OPEN_MS);
  }, [selected, fit, glideTile, glideTo, zoomAt]);

  const openRef = useRef({ onOpen, onDismiss, selected });
  openRef.current = { onOpen, onDismiss, selected };
  const openFrom = useCallback((tile: Tile, keyboard: boolean) => {
    if (openTile.current?.key === tile.key && openRef.current.selected) return openRef.current.onDismiss();
    clicked.current = tile;
    openRef.current.onOpen(tile.design, keyboard);
  }, []);

  // Results ripple up from the top middle. Nothing travels from its old place: that direction would mean nothing.
  useLayoutEffect(() => {
    const s = snap.current;
    if (!s || !win || !stage.current || !layer.current || win.layout === s.from) return;
    snap.current = undefined;
    view.current!.querySelectorAll("[data-ghost]").forEach((g) => g.remove());
    stage.current.before(s.ghost);
    s.ghost
      .animate([{}, { opacity: 0 }], { duration: 120, easing: OUT, fill: "forwards" })
      .finished.then(() => s.ghost.remove(), () => {});
    if (prefersStill()) {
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
    if (pointers.current.size === 0) moved.current = false;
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
    if (!a || b.t === a.t || prefersStill()) return;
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
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(e) => {
        if (!moved.current) return;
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
              px={widthFor(t.design.image, t.w * (openKey && openKey !== t.key ? Math.min(1, win!.z) : win!.z) * dpr)}
              state={openKey === null ? "rest" : openKey === t.key ? "open" : "dim"}
              delay={intro ? introDelay(t) : null}
              near={inView(t)}
            onOpen={openFrom}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
