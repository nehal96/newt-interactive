// Hemoglobin's heme, which you can turn; a click brings the oxygen in or lets it go.
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@lib/utils";
import { createHemeRenderer, type Turn } from "./renderer";

const BIND_MS = 1300;
const PER_PIXEL = 0.009;

const smooth = (t: number) => t * t * (3 - 2 * t);
const times = (a: Turn, b: Turn) =>
  a.map((r) =>
    [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]),
  ) as Turn;
const about = (x: number, y: number): Turn =>
  times(
    [
      [1, 0, 0],
      [0, Math.cos(x), -Math.sin(x)],
      [0, Math.sin(x), Math.cos(x)],
    ],
    [
      [Math.cos(y), 0, Math.sin(y)],
      [0, 1, 0],
      [-Math.sin(y), 0, Math.cos(y)],
    ],
  );

const REST = about(0.4, 0.6);

export default function HemePanel({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const live = useRef({
    turn: REST,
    bound: 0,
    on: false,
    drag: null as { x: number; y: number; far: number } | null,
    dragged: false,
    frame: 0,
    last: 0,
    draw: () => {},
  });

  useEffect(() => {
    const s = live.current;
    const el = canvas.current!;
    const start = () => {
      try {
        const renderer = createHemeRenderer(el);
        s.draw = () =>
          renderer.draw(
            s.turn,
            smooth(s.bound),
            el.clientWidth,
            el.clientHeight,
          );
        s.draw();
        setDrawn(true);
      } catch {
        // The still picture stays.
      }
    };
    const lost = (e: Event) => {
      e.preventDefault();
      s.draw = () => {};
      setDrawn(false);
    };
    start();
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", start);
    const resized = new ResizeObserver(() => s.draw());
    resized.observe(el);
    return () => {
      resized.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", start);
      cancelAnimationFrame(s.frame);
      s.frame = 0;
    };
  }, []);

  /** Draws once, and keeps drawing while the oxygen is on its way. */
  const run = () => {
    const s = live.current;
    if (s.frame) return;
    s.last = performance.now();
    s.frame = requestAnimationFrame(function step(now) {
      const to = s.on ? 1 : 0;
      const by = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 1
        : Math.max(0, Math.min(50, now - s.last)) / BIND_MS;
      s.last = now;
      s.bound =
        to > s.bound ? Math.min(to, s.bound + by) : Math.max(to, s.bound - by);
      s.draw();
      s.frame = s.bound === to ? 0 : requestAnimationFrame(step);
    });
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button) return;
    live.current.drag = { x: e.clientX, y: e.clientY, far: 0 };
    live.current.dragged = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const s = live.current;
    if (!s.drag) return;
    const [dx, dy] = [e.clientX - s.drag.x, e.clientY - s.drag.y];
    const far = s.drag.far + Math.abs(dx) + Math.abs(dy);
    s.drag = { x: e.clientX, y: e.clientY, far };
    if (far < 5) return;
    s.dragged = true;
    s.turn = times(about(dy * PER_PIXEL, dx * PER_PIXEL), s.turn);
    run();
  };
  const release = () => {
    live.current.drag = null;
  };
  const click = () => {
    const s = live.current;
    if (s.dragged) {
      s.dragged = false;
      return;
    }
    s.on = !s.on;
    setOn(s.on);
    run();
  };
  const key = (e: KeyboardEvent) => {
    const by = {
      ArrowLeft: [0, -0.2],
      ArrowRight: [0, 0.2],
      ArrowUp: [-0.2, 0],
      ArrowDown: [0.2, 0],
    }[e.key];
    if (!by) return;
    e.preventDefault();
    live.current.turn = times(about(by[0], by[1]), live.current.turn);
    run();
  };

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label="Oxygen bound to the heme. Arrow keys turn the molecule."
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onClick={click}
      onKeyDown={key}
      className={cn(
        "relative cursor-grab touch-pan-y select-none rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink-900 active:cursor-grabbing",
        className,
      )}
    >
      {/* The canvas at rest, for before it loads. Export it again when the drawing changes, or it jumps. */}
      <img
        src="/images/hemoglobin-heme.webp"
        alt=""
        draggable={false}
        className={cn(
          "pointer-events-none absolute inset-0 h-full w-full object-contain",
          drawn && "invisible",
        )}
      />
      <canvas
        ref={canvas}
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 h-full w-full",
          !drawn && "invisible",
        )}
      />
    </button>
  );
}
