// A microscope's eyepiece over the Design in Biology wall: a round field of it, magnified, that can be dragged about.
import {
  type PointerEvent,
  type ReactNode,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@lib/utils";
import { type DesignImage, srcAt, widthFor } from "@lib/designs/design";
import { decoded } from "@lib/designs/handoff";
import { springEasing, springOr } from "@lib/spring";

type Point = { x: number; y: number };
type Rect = Point & { w: number; h: number };

export type LensTile = Rect & { key: string; image: DesignImage };
/** The wall point at the middle of the box the lens lives in, and how far the wall is zoomed. */
export type LensView = Point & { z: number };

export type MicroscopeHandle = {
  /** One frame: where the wall is, and the time since the last frame. */
  frame: (view: LensView, dt: number) => void;
  /** Grows out of `from`, a rectangle in the box: the button it was kept in. */
  grow: (from: Rect) => void;
  /** Shrinks back into `to`, resolving once it is there. */
  shrink: (to: Rect) => Promise<void>;
};

const POWER = 2;
// Time for the lens to close 63% of the gap to the pointer: a little weight, like a stage being moved.
const FOLLOW_MS = 55;
// Screen pixels mounted beyond the field on each side, so a moving lens rarely waits for a tile.
const SPARE = 160;
const RIM = 10;
const MORPH_MS = 560;
const MORPH = springEasing(MORPH_MS, 1, 13);
// The glass drop clears to the view inside it early on the way out, and clouds over only late on the way back.
const CLEARS = [0.06, 0.32];
const CLOUDS = [0.5, 0.8];
// Pushing past the edge: how far past it reaches full speed, that speed as a share of the screen per second, and how
// long the speed takes to catch up, so the wall eases into moving and out of it.
const PUSH_RAMP = 90;
const PUSH_SPEED = 0.5;
const PUSH_EASE_MS = 140;

type Props = {
  tilesIn: (r: Rect) => LensTile[];
  box: { w: number; h: number; dpr: number };
  diameter: number;
  /** Where the lens rests until it is dragged, in the box. */
  start: Point;
  still: boolean;
  /** A wheel turned over the lens, for whatever is under it. */
  onWheel?: (e: WheelEvent) => void;
  /** What the button shows, sized in `1em`: the lens carries it away as it leaves and brings it back. */
  badge?: ReactNode;
  /** The badge's size on the button, in pixels. */
  badgePx?: number;
  /** The lens is held against the box's edge: move what is under it by this much, in screen pixels. */
  onEdge?: (dx: number, dy: number) => void;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/** `scale` is how many screen pixels a wall pixel takes in the field when this tile was drawn. */
function Tile({
  tile,
  scale,
  dpr,
}: {
  tile: LensTile;
  scale: number;
  dpr: number;
}) {
  const known = decoded.get(tile.image.base);
  const base = known ?? widthFor(tile.image, (tile.w * scale * dpr) / POWER);
  const sharp = widthFor(tile.image, tile.w * scale * dpr);
  return (
    <div
      className="absolute left-0 top-0 overflow-hidden"
      style={{
        width: tile.w * scale,
        height: tile.h * scale,
        transform: `translate(${tile.x * scale}px, ${tile.y * scale}px)`,
        background: tile.image.color,
      }}
    >
      {/* The file already on screen is here at once; the sharper one replaces it once it arrives. */}
      <img
        src={srcAt(tile.image, base)}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {sharp > base && (
        <img
          src={srcAt(tile.image, sharp)}
          alt=""
          draggable={false}
          decoding="async"
          onLoad={(e) => (e.currentTarget.dataset.ready = "")}
          className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 data-[ready]:opacity-100"
        />
      )}
    </div>
  );
}

export const Microscope = forwardRef<MicroscopeHandle, Props>(
  function Microscope(
    {
      tilesIn,
      box,
      diameter,
      start,
      still,
      onWheel,
      badge,
      badgePx = 20,
      onEdge,
    },
    ref,
  ) {
    const r = diameter / 2;
    const lens = useRef<HTMLDivElement>(null);
    const pop = useRef<HTMLDivElement>(null);
    // The lens proper (rim and view), and a plain drop of glass like the button's, shown while it travels.
    const glass = useRef<HTMLDivElement>(null);
    const drop = useRef<HTMLDivElement>(null);
    const mark = useRef<HTMLDivElement>(null);
    const field = useRef<HTMLDivElement>(null);
    const pos = useRef<Point>(start);
    const target = useRef<Point>(start);
    // The wall area whose tiles are mounted, and the scale they were drawn at; the field stretches to the live zoom.
    const [mounted, setMounted] = useState<{
      rect: Rect;
      scale: number;
    } | null>(null);
    const grab = useRef<{ id: number; dx: number; dy: number } | null>(null);
    const push = useRef<Point>({ x: 0, y: 0 });
    const drift = useRef<Point>({ x: 0, y: 0 });
    const edge = useRef(onEdge);
    edge.current = onEdge;
    const [held, setHeld] = useState(false);

    const inBox = (e: PointerEvent) => {
      const frame = lens.current!.parentElement!.getBoundingClientRect();
      return { x: e.clientX - frame.left, y: e.clientY - frame.top };
    };
    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const p = inBox(e);
      grab.current = {
        id: e.pointerId,
        dx: p.x - pos.current.x,
        dy: p.y - pos.current.y,
      };
      setHeld(true);
    };
    const onPointerMove = (e: PointerEvent) => {
      const g = grab.current;
      if (!g || g.id !== e.pointerId) return;
      const p = inBox(e);
      const margin = r + 12;
      const want = { x: p.x - g.dx, y: p.y - g.dy };
      target.current = {
        x: Math.min(box.w - margin, Math.max(margin, want.x)),
        y: Math.min(box.h - margin, Math.max(margin, want.y)),
      };
      // How far the hand has gone on past where the lens has to stop.
      push.current = {
        x: want.x - target.current.x,
        y: want.y - target.current.y,
      };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (grab.current?.id !== e.pointerId) return;
      grab.current = null;
      push.current = { x: 0, y: 0 };
      setHeld(false);
    };

    // React's wheel listener is passive, and this one must call preventDefault.
    useEffect(() => {
      const el = lens.current;
      if (!el || !onWheel) return;
      const wheel = (e: WheelEvent) => {
        e.preventDefault();
        onWheel(e);
      };
      el.addEventListener("wheel", wheel, { passive: false });
      return () => el.removeEventListener("wheel", wheel);
    }, [onWheel]);

    // The badge scales with the lens, so it is drawn at whatever size makes it `badgePx` when the lens is on the button.
    const fitBadge = (on: Rect) => {
      if (mark.current)
        mark.current.style.fontSize = `${(badgePx * (diameter + 2 * RIM)) / on.w}px`;
    };

    // From a rectangle in the box to the transform that puts the whole lens, rim and all, over it.
    const over = (to: Rect) => {
      const s = to.w / (diameter + 2 * RIM);
      return `translate(${to.x + to.w / 2 - pos.current.x}px, ${to.y + to.h / 2 - pos.current.y}px) scale(${s})`;
    };

    useImperativeHandle(
      ref,
      () => ({
        grow: (from) => {
          if (still) return;
          const [a, b] = CLEARS;
          const t = { duration: MORPH_MS };
          fitBadge(from);
          pop.current?.animate(
            [
              { transform: over(from), easing: springOr(MORPH) },
              { transform: "none" },
            ],
            t,
          );
          mark.current?.animate(
            [{ opacity: 1 }, { opacity: 0, offset: a + 0.06 }, { opacity: 0 }],
            t,
          );
          drop.current?.animate(
            [
              { opacity: 1 },
              { opacity: 1, offset: a },
              { opacity: 0, offset: b },
              { opacity: 0 },
            ],
            t,
          );
          glass.current?.animate(
            [
              { opacity: 0 },
              { opacity: 0, offset: a },
              { opacity: 1, offset: b },
              { opacity: 1 },
            ],
            t,
          );
        },
        shrink: async (to) => {
          if (still || !pop.current) return;
          const [a, b] = CLOUDS;
          const t = { duration: MORPH_MS, fill: "forwards" } as const;
          fitBadge(to);
          // The view stays clear most of the way home, then turns to the button's glass and picks up its badge as it lands.
          glass.current?.animate(
            [
              { opacity: 1 },
              { opacity: 1, offset: a },
              { opacity: 0, offset: b },
              { opacity: 0 },
            ],
            t,
          );
          drop.current?.animate(
            [
              { opacity: 0 },
              { opacity: 0, offset: a },
              { opacity: 1, offset: b },
              { opacity: 1 },
            ],
            t,
          );
          mark.current?.animate(
            [{ opacity: 0 }, { opacity: 0, offset: b - 0.1 }, { opacity: 1 }],
            t,
          );
          const anim = pop.current.animate(
            [
              { transform: "none", easing: springOr(MORPH) },
              { transform: over(to) },
            ],
            t,
          );
          await anim.finished.catch(() => {});
        },
        frame: (view, dt) => {
          const p = pos.current;
          const t = target.current;
          const k = still ? 1 : 1 - Math.exp(-dt / FOLLOW_MS);
          pos.current = { x: p.x + (t.x - p.x) * k, y: p.y + (t.y - p.y) * k };
          if (edge.current) {
            const pace = (o: number, extent: number) =>
              Math.sign(o) *
              PUSH_SPEED *
              extent *
              smooth(Math.min(1, Math.abs(o) / PUSH_RAMP));
            const ease = still ? 1 : 1 - Math.exp(-dt / PUSH_EASE_MS);
            const d = drift.current;
            const want = {
              x: pace(push.current.x, box.w),
              y: pace(push.current.y, box.h),
            };
            drift.current = {
              x: d.x + (want.x - d.x) * ease,
              y: d.y + (want.y - d.y) * ease,
            };
            const v = drift.current;
            if (Math.abs(v.x) + Math.abs(v.y) > 1)
              edge.current((v.x * dt) / 1000, (v.y * dt) / 1000);
          }
          const { x, y } = pos.current;
          const scale = POWER * view.z;
          // The wall point under the lens's centre.
          const world = {
            x: view.x + (x - box.w / 2) / view.z,
            y: view.y + (y - box.h / 2) / view.z,
          };
          if (lens.current)
            lens.current.style.transform = `translate3d(${x - r}px, ${y - r}px, 0)`;
          const m = mounted;
          if (field.current && m)
            field.current.style.transform = `translate3d(${r - world.x * scale}px, ${r - world.y * scale}px, 0) scale(${scale / m.scale})`;
          const half = r / scale;
          const spare = SPARE / scale;
          if (
            !m ||
            Math.abs(Math.log2(scale / m.scale)) > 0.3 ||
            world.x - half < m.rect.x ||
            world.y - half < m.rect.y ||
            world.x + half > m.rect.x + m.rect.w ||
            world.y + half > m.rect.y + m.rect.h
          )
            setMounted({
              rect: {
                x: world.x - half - spare,
                y: world.y - half - spare,
                w: 2 * (half + spare),
                h: 2 * (half + spare),
              },
              scale,
            });
        },
      }),
      [box.w, box.h, r, still, mounted, diameter],
    );

    const inField = useMemo(
      () => (mounted ? tilesIn(mounted.rect) : []),
      [tilesIn, mounted],
    );

    return (
      <div
        ref={lens}
        aria-hidden
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        // A drag ends in a click, which would otherwise reach whatever is under the lens.
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "pointer-events-auto absolute left-0 top-0 touch-none select-none",
          held ? "cursor-grabbing" : "cursor-grab",
        )}
        style={{
          width: diameter,
          height: diameter,
          transform: `translate3d(${start.x - r}px, ${start.y - r}px, 0)`,
        }}
      >
        <div ref={pop} className="absolute inset-0">
          <div
            className={cn(
              "absolute inset-0 transition-transform duration-200 ease-out",
              held && "scale-[1.04]",
            )}
          >
            <div ref={glass} className="absolute inset-0">
              {/* The barrel's glass rim: the wall behind it, softened. The field covers its middle. */}
              <div
                className="absolute rounded-full bg-white/30 shadow-[0_24px_48px_-16px_rgba(26,24,37,.55),0_0_0_1px_rgba(26,24,37,.1),inset_1.5px_1.5px_0_rgba(255,255,255,.9),inset_-1px_-1px_0_rgba(255,255,255,.45)] backdrop-blur-[6px] backdrop-saturate-150"
                style={{ inset: -RIM }}
              />
              <div className="absolute inset-0 overflow-hidden rounded-full bg-paper [isolation:isolate]">
                <div ref={field} className="absolute left-0 top-0 h-0 w-0">
                  {mounted &&
                    inField.map((t) => (
                      <Tile
                        key={t.key}
                        tile={t}
                        scale={mounted.scale}
                        dpr={box.dpr}
                      />
                    ))}
                </div>
                {/* Light falling off towards the edge of the field, and a soft reflection on the glass. */}
                <div className="absolute inset-0 rounded-full shadow-[inset_0_0_32px_rgba(26,24,37,.42),inset_0_0_0_1px_rgba(26,24,37,.3)]" />
                <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_32%_24%,rgba(255,255,255,.3),transparent_42%)]" />
                {/* An eyepiece scale. */}
                <svg
                  viewBox="0 0 100 14"
                  className="absolute left-1/2 w-[38%] -translate-x-1/2 overflow-visible [filter:drop-shadow(0_0_1px_rgba(26,24,37,.7))]"
                  style={{ bottom: "19%" }}
                >
                  <g stroke="white" strokeWidth="0.9" opacity=".9">
                    <line x1="0" y1="10" x2="100" y2="10" />
                    {Array.from({ length: 11 }, (_, i) => (
                      <line
                        key={i}
                        x1={i * 10}
                        x2={i * 10}
                        y1={i % 5 === 0 ? 2 : 6}
                        y2="10"
                      />
                    ))}
                  </g>
                </svg>
                <span className="absolute right-[22%] top-[20%] font-mono text-[10px] tracking-[0.08em] text-white [text-shadow:0_0_2px_rgba(26,24,37,.8)]">
                  ×{POWER}
                </span>
              </div>
            </div>
            <div
              ref={drop}
              className="absolute rounded-full bg-paper/90 opacity-0 shadow-[0_0_0_1px_rgba(26,24,37,.06),0_8px_24px_-10px_rgba(26,24,37,.3)] backdrop-blur-xl"
              style={{ inset: -RIM }}
            >
              <div
                ref={mark}
                className="absolute inset-0 grid place-items-center text-ink-800 opacity-0"
              >
                {badge}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  },
);
