// The wall's microscope: a button the lens grows out of, to be dragged over the wall, and shrinks back into.
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { PiMicroscope } from "react-icons/pi";
import { cn } from "@lib/utils";
import { springEasing, springOr } from "@lib/spring";
import type { Layout, Rect } from "@lib/designs/layout";
import { type LensTile, Microscope, type MicroscopeHandle } from "@ui/site";
import type { WallHandle } from "./Wall";

type State = "in" | "growing" | "out" | "returning";
// The lens grows from and returns to the button's round end, where the icon sits when the button is a circle.
const SLOT = 44;
// Once the lens has settled in the middle: Put back appears where the button was.
const OUT_AFTER_MS = 520;
const STRETCH = springEasing(480, 1, 14);

const still = () =>
  typeof window !== "undefined" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useScope(
  wall: RefObject<WallHandle | null>,
  layout: Layout | null,
) {
  const [state, setState] = useState<State>("in");
  const button = useRef<HTMLButtonElement | null>(null);
  const lens = useRef<MicroscopeHandle>(null);
  const growing = useRef(false);
  const [box, setBox] = useState<{ w: number; h: number; dpr: number } | null>(
    null,
  );

  useEffect(() => {
    const measure = () =>
      setBox({
        w: innerWidth,
        h: innerHeight,
        dpr: Math.min(3, devicePixelRatio),
      });
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, []);

  // The button keeps its right edge as it stretches, so its round end is the same place in either shape.
  const slot = (): Rect => {
    const r = button.current!.getBoundingClientRect();
    return {
      x: r.right - SLOT,
      y: r.top + r.height / 2 - SLOT / 2,
      w: SLOT,
      h: SLOT,
    };
  };

  const toggle = useCallback(async () => {
    if (state === "in") {
      growing.current = true;
      setState("growing");
      setTimeout(
        () => setState((s) => (s === "growing" ? "out" : s)),
        still() ? 0 : OUT_AFTER_MS,
      );
      return;
    }
    if (state !== "out") return;
    setState("returning");
    await lens.current?.shrink(slot());
    setState("in");
  }, [state]);

  const step = useCallback(
    (dt: number) => {
      const v = wall.current?.view();
      if (v) lens.current?.frame(v, dt);
    },
    [wall],
  );

  // Drawn once before the first paint, so it grows already showing the wall under it.
  useLayoutEffect(() => {
    if (state !== "growing" || !growing.current) return;
    growing.current = false;
    step(0);
    lens.current?.grow(slot());
  }, [state, step]);

  useEffect(() => {
    if (state === "in") return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      step(Math.min(50, now - last));
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state, step]);

  const tilesIn = useCallback(
    (r: Rect): LensTile[] =>
      (wall.current?.tilesIn(r) ?? []).map(({ key, x, y, w, h, design }) => ({
        key,
        x,
        y,
        w,
        h,
        image: design.image,
      })),
    // A new layout puts other tiles under the lens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wall, layout],
  );
  const wheel = useCallback((e: WheelEvent) => wall.current?.wheel(e), [wall]);
  const pan = useCallback(
    (dx: number, dy: number) => wall.current?.panBy(dx, dy),
    [wall],
  );

  return { state, toggle, button, lens, box, tilesIn, wheel, pan };
}

type Scope = ReturnType<typeof useScope>;

export function ScopeButton({
  scope,
  className,
}: {
  scope: Scope;
  className?: string;
}) {
  const { state } = scope;
  const stretched = state === "out";
  // The spring and the motion setting are the browser's to know, so they wait for it, keeping server and client alike.
  const [motion, setMotion] = useState<{ ms: string; easing: string } | null>(
    null,
  );
  useEffect(
    () =>
      setMotion(
        still()
          ? { ms: "0ms", easing: "linear" }
          : { ms: "480ms, 160ms", easing: `${springOr(STRETCH)}, ease-out` },
      ),
    [],
  );
  // Put back arrives already wide; only on the way home does its text fold away.
  const folding = state === "returning" ? motion : null;
  return (
    <button
      ref={scope.button}
      type="button"
      onClick={scope.toggle}
      aria-pressed={state !== "in"}
      aria-label={
        state === "in" ? "Take out the microscope" : "Put the microscope back"
      }
      className={cn(
        "pointer-events-auto flex h-11 shrink-0 items-center rounded-full font-ui text-sm text-ink-800 transition-[transform,opacity,color] ease-out hover:text-ink-900 active:scale-95",
        className,
        // The button has become the lens: nothing is left in its place until the lens has settled.
        state === "growing"
          ? "pointer-events-none scale-90 opacity-0 duration-0"
          : "scale-100 opacity-100 duration-300",
      )}
    >
      <span className="grid h-11 w-11 place-items-center">
        <PiMicroscope aria-hidden size={20} />
      </span>
      <span
        aria-hidden
        className="grid transition-[grid-template-columns,opacity]"
        style={{
          gridTemplateColumns: stretched ? "1fr" : "0fr",
          opacity: stretched ? 1 : 0,
          transitionDuration: folding?.ms ?? "0ms",
          transitionTimingFunction: folding?.easing,
        }}
      >
        <span className="overflow-hidden whitespace-nowrap">
          <span className="block pr-4">Put back</span>
        </span>
      </span>
    </button>
  );
}

export function WallLens({ scope, wide }: { scope: Scope; wide: boolean }) {
  const { box } = scope;
  if (scope.state === "in" || !box) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      <Microscope
        ref={scope.lens}
        tilesIn={scope.tilesIn}
        box={box}
        diameter={wide ? 300 : 200}
        start={{ x: box.w / 2, y: box.h / 2 }}
        still={still()}
        onWheel={scope.wheel}
        onEdge={scope.pan}
        badge={<PiMicroscope aria-hidden size="1em" />}
      />
    </div>
  );
}
