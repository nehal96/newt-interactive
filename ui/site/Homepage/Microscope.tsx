// A microscope's eyepiece over the window: a round field of the wall, magnified, that can be dragged about.
import {
  type PointerEvent,
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@lib/utils";
import { srcAt, widthFor } from "@lib/designs/design";
import type { WindowTile } from "@lib/designs/window";

type Point = { x: number; y: number };
type Rect = Point & { w: number; h: number };

export type MicroscopeHandle = {
  /** One frame: `cam` is the wall point at the window's centre, `dt` the time since the last frame. */
  frame: (cam: Point, dt: number) => void;
};

const POWER = 2;
// Time for the lens to close 63% of the gap to the pointer: a little weight, like a stage being moved.
const FOLLOW_MS = 55;
// Wall pixels mounted beyond the field on each side, so a moving lens rarely waits for a tile.
const SPARE = 160;

type Props = {
  tiles: WindowTile[];
  box: { w: number; h: number; dpr: number };
  diameter: number;
  still: boolean;
};

function LensTile({ tile, dpr }: { tile: WindowTile; dpr: number }) {
  const base = widthFor(tile.image, tile.w * dpr);
  const sharp = widthFor(tile.image, tile.w * POWER * dpr);
  return (
    <div
      className="absolute left-0 top-0 overflow-hidden"
      style={{
        width: tile.w * POWER,
        height: tile.h * POWER,
        transform: `translate(${tile.x * POWER}px, ${tile.y * POWER}px)`,
        background: tile.image.color,
      }}
    >
      {/* The window's own file is already here; the sharper one replaces it once it arrives. */}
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
  function Microscope({ tiles, box, diameter, still }, ref) {
    const r = diameter / 2;
    const lens = useRef<HTMLDivElement>(null);
    const field = useRef<HTMLDivElement>(null);
    const centre = { x: box.w / 2, y: box.h / 2 - (box.h > 420 ? 24 : 36) };
    const pos = useRef<Point>(centre);
    const target = useRef<Point>(centre);
    const [mounted, setMounted] = useState<Rect>({
      x: -r - SPARE,
      y: -r - SPARE,
      w: diameter + 2 * SPARE,
      h: diameter + 2 * SPARE,
    });
    const grab = useRef<{ id: number; dx: number; dy: number } | null>(null);
    const [held, setHeld] = useState(false);

    // In the window's own coordinates, kept clear of its edges.
    const inWindow = (e: PointerEvent) => {
      const frame = lens.current!.parentElement!.getBoundingClientRect();
      return { x: e.clientX - frame.left, y: e.clientY - frame.top };
    };
    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const p = inWindow(e);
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
      const p = inWindow(e);
      const margin = r + 12;
      target.current = {
        x: Math.min(box.w - margin, Math.max(margin, p.x - g.dx)),
        y: Math.min(box.h - margin, Math.max(margin, p.y - g.dy)),
      };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (grab.current?.id !== e.pointerId) return;
      grab.current = null;
      setHeld(false);
    };

    useImperativeHandle(
      ref,
      () => ({
        frame: (cam, dt) => {
          const p = pos.current;
          const t = target.current;
          const k = still ? 1 : 1 - Math.exp(-dt / FOLLOW_MS);
          pos.current = { x: p.x + (t.x - p.x) * k, y: p.y + (t.y - p.y) * k };
          const { x, y } = pos.current;
          // The wall point under the lens's centre, seen POWER times larger.
          const world = { x: cam.x + x - box.w / 2, y: cam.y + y - box.h / 2 };
          if (lens.current)
            lens.current.style.transform = `translate3d(${x - r}px, ${y - r}px, 0)`;
          if (field.current)
            field.current.style.transform = `translate3d(${r - world.x * POWER}px, ${r - world.y * POWER}px, 0)`;
          const half = r / POWER;
          const m = mounted;
          if (
            world.x - half < m.x ||
            world.y - half < m.y ||
            world.x + half > m.x + m.w ||
            world.y + half > m.y + m.h
          )
            setMounted({
              x: world.x - half - SPARE,
              y: world.y - half - SPARE,
              w: 2 * (half + SPARE),
              h: 2 * (half + SPARE),
            });
        },
      }),
      [box.w, box.h, r, still, mounted],
    );

    const inField = useMemo(
      () =>
        tiles.filter(
          (t) =>
            t.x < mounted.x + mounted.w &&
            t.x + t.w > mounted.x &&
            t.y < mounted.y + mounted.h &&
            t.y + t.h > mounted.y,
        ),
      [tiles, mounted],
    );

    return (
      <div
        ref={lens}
        aria-hidden
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        // A drag ends in a click, which would otherwise open the wall.
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "pointer-events-auto absolute left-0 top-0 touch-none select-none",
          held ? "cursor-grabbing" : "cursor-grab",
        )}
        style={{
          width: diameter,
          height: diameter,
          transform: `translate3d(${centre.x - r}px, ${centre.y - r}px, 0)`,
        }}
      >
        <div
          className={cn(
            "absolute inset-0 transition-transform duration-200 ease-out",
            held && "scale-[1.04]",
          )}
        >
          {/* The barrel's glass rim: the wall behind it, softened. The field covers its middle. */}
          <div className="absolute -inset-[10px] rounded-full bg-white/30 shadow-[0_24px_48px_-16px_rgba(26,24,37,.55),0_0_0_1px_rgba(26,24,37,.1),inset_1.5px_1.5px_0_rgba(255,255,255,.9),inset_-1px_-1px_0_rgba(255,255,255,.45)] backdrop-blur-[6px] backdrop-saturate-150" />
          <div className="absolute inset-0 overflow-hidden rounded-full bg-paper [isolation:isolate]">
            <div ref={field} className="absolute left-0 top-0 h-0 w-0">
              {inField.map((t) => (
                <LensTile key={t.key} tile={t} dpr={box.dpr} />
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
      </div>
    );
  },
);
