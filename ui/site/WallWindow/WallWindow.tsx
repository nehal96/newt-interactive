// The homepage's window onto Design in Biology: the wall's own tiles, drifting, which open out into the wall itself.
import {
  type MouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { cn } from "@lib/utils";
import { WALL_PATH, restingSharpness, srcAt, widthFor } from "@lib/designs/design";
import { arriveAt, decoded } from "@lib/designs/handoff";
import type { WindowTile, WindowTiles } from "@lib/designs/window";
import { FiX } from "react-icons/fi";
import { LiquidGlass } from "./LiquidGlass";
import { springEasing, springOr, still } from "@lib/spring";
import { type LensTile, Microscope, type MicroscopeHandle } from "./Microscope";

type Point = { x: number; y: number };
type Rect = Point & { w: number; h: number };
// What a reader on a slow device can step down to, cheapest last. Only ever on their say-so.
const STEPS = ["microscope", "frosted", "still"] as const;
type Step = (typeof STEPS)[number];
const STEP_KEY = "newt:window-step";
const DECLINED_KEY = "newt:window-slow-declined";
// Load, decoding and scrolling stutter any device, so frames are judged only after this, and not while the page moves.
const WARM_MS = 4000;
const SCROLL_QUIET_MS = 400;

/**
 * Under 25 fps, or too many frames well over the display's own pace. The quickest tenth of frames stands in for that
 * pace, so a 120 Hz screen isn't judged by 60 Hz numbers, and a phone holding a steady 30 in low-power mode is left be.
 */
function struggling(frames: number[]) {
  const sorted = [...frames].sort((a, b) => a - b);
  const pace = sorted[Math.floor(sorted.length / 10)];
  return (
    pace > 40 ||
    frames.filter((f) => f > pace * 1.6 + 2).length / frames.length > 0.2
  );
}

type Opening = {
  inset: [number, number, number, number];
  centre: Point;
  cam: Point;
  vw: number;
  vh: number;
};

// How far the view wanders from the wall's centre, and how long one sweep takes. Must stay inside the tiles the server cut.
const DRIFT = { wide: { x: 180, y: 140 }, narrow: { x: 70, y: 110 } };
const PERIOD = { x: 110_000, y: 80_000 };
const RADIUS = 20;
const PRESS_MS = 110;
const PRESS = 6;
const GROW_MS = 720;

const SPRING = springEasing(GROW_MS);

const insetOf = ([t, r, b, l]: number[], radius: number) =>
  `inset(${t}px ${r}px ${b}px ${l}px round ${radius}px)`;

function TileImage({ tile, dpr }: { tile: WindowTile; dpr: number }) {
  const width = widthFor(tile.image, tile.w * dpr);
  return (
    <div
      className="absolute left-0 top-0 overflow-hidden"
      style={{
        width: tile.w,
        height: tile.h,
        transform: `translate(${tile.x}px, ${tile.y}px)`,
        background: tile.image.color,
      }}
    >
      <img
        src={srcAt(tile.image, width)}
        alt=""
        draggable={false}
        decoding="async"
        onLoad={(e) => {
          decoded.set(
            tile.image.base,
            Math.max(width, decoded.get(tile.image.base) ?? 0),
          );
          e.currentTarget.dataset.ready = "";
        }}
        className="block h-full w-full object-cover opacity-0 transition-opacity duration-300 data-[ready]:opacity-100"
      />
    </div>
  );
}

export function WallWindow({ tiles }: { tiles: WindowTiles }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const ui = useRef<HTMLDivElement>(null);
  const scope = useRef<MicroscopeHandle>(null);
  const cam = useRef<Point>({ x: 0, y: 0 });
  // Kept for the visit, so a device isn't made to stutter again on the way back.
  const [step, setStep] = useState<Step>("microscope");
  useEffect(() => {
    const saved = sessionStorage.getItem(STEP_KEY) as Step | null;
    if (saved && STEPS.includes(saved)) setStep(saved);
  }, []);
  const [slow, setSlow] = useState(false);
  const stepDown = () => {
    setSlow(false);
    setStep((s) => {
      const next = STEPS[Math.min(STEPS.indexOf(s) + 1, STEPS.length - 1)];
      sessionStorage.setItem(STEP_KEY, next);
      return next;
    });
  };
  const keep = () => {
    setSlow(false);
    sessionStorage.setItem(DECLINED_KEY, "1");
  };
  const clock = useRef(0);
  const [size, setSize] = useState<{
    wide: boolean;
    w: number;
    h: number;
    dpr: number;
  } | null>(null);
  const [opening, setOpening] = useState<Opening | null>(null);
  // Someone is reaching for the window: the rest of the screen's worth of tiles starts loading, hidden, before the click.
  const [primed, setPrimed] = useState<Rect | null>(null);

  useEffect(() => {
    const el = box.current!;
    const measure = () =>
      setSize({
        wide: matchMedia("(min-width: 768px)").matches,
        w: el.clientWidth,
        h: el.clientHeight,
        dpr: restingSharpness(),
      });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const set = size?.wide ? tiles.wide : tiles.narrow;
  const drift = size?.wide ? DRIFT.wide : DRIFT.narrow;

  // At rest, whatever the drift can bring into the window; opening, the whole screen around it.
  const shown = useMemo(() => {
    if (!size) return [];
    const { x: cx, y: cy } = opening?.cam ?? { x: 0, y: 0 };
    const rects: Rect[] = opening
      ? [
          {
            x: cx - opening.centre.x,
            y: cy - opening.centre.y,
            w: opening.vw,
            h: opening.vh,
          },
        ]
      : [
          {
            x: -size.w / 2 - drift.x - 40,
            y: -size.h / 2 - drift.y - 40,
            w: size.w + 2 * drift.x + 80,
            h: size.h + 2 * drift.y + 80,
          },
        ];
    if (primed && !opening) rects.push(primed);
    return set.filter((t) =>
      rects.some(
        (r) =>
          t.x < r.x + r.w &&
          t.x + t.w > r.x &&
          t.y < r.y + r.h &&
          t.y + t.h > r.y,
      ),
    );
  }, [set, size, opening, drift, primed]);

  const lensTiles = useCallback(
    (r: Rect): LensTile[] =>
      shown.filter(
        (t) =>
          t.x < r.x + r.w &&
          t.x + t.w > r.x &&
          t.y < r.y + r.h &&
          t.y + t.h > r.y,
      ),
    [shown],
  );

  const prime = () => {
    if (primed || !box.current) return;
    router.prefetch(WALL_PATH);
    const r = box.current.getBoundingClientRect();
    const centre = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    setPrimed({
      x: -centre.x - drift.x,
      y: -centre.y - drift.y,
      w: innerWidth + 2 * drift.x,
      h: innerHeight + 2 * drift.y,
    });
  };

  const place = useCallback((p: Point) => {
    cam.current = p;
    if (layer.current)
      layer.current.style.transform = `translate3d(${-p.x}px, ${-p.y}px, 0)`;
  }, []);

  // The drift runs only while the window is on screen.
  useEffect(() => {
    if (!size || opening) return;
    const calm = still() || step === "still";
    const placeAtClock = () => {
      const c = clock.current;
      place({
        x: drift.x * Math.sin((2 * Math.PI * c) / PERIOD.x),
        y: drift.y * Math.sin((2 * Math.PI * c) / PERIOD.y),
      });
    };
    if (calm && step !== "microscope") return placeAtClock();
    let frame = 0;
    let warm = 0;
    let last: number | null = null;
    let seen: number[] = [];
    let strikes = 0;
    let scrolled = 0;
    const judge = !calm && !sessionStorage.getItem(DECLINED_KEY);
    const onScroll = () => (scrolled = performance.now());
    addEventListener("scroll", onScroll, { passive: true });
    const tick = (now: number) => {
      const dt = last === null ? 0 : now - last;
      last = now;
      if (!calm) clock.current += Math.min(50, dt);
      warm += Math.min(50, dt);
      placeAtClock();
      scope.current?.frame({ ...cam.current, z: 1 }, Math.min(50, dt));
      if (judge && strikes < 3 && warm > WARM_MS && dt > 0 && dt < 250 && now - scrolled > SCROLL_QUIET_MS) {
        seen.push(dt);
        if (seen.length === 90) {
          strikes = struggling(seen) ? strikes + 1 : 0;
          seen = [];
          if (strikes === 3) setSlow(true);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      last = null;
      if (e.isIntersecting) frame = requestAnimationFrame(tick);
    });
    io.observe(box.current!);
    return () => {
      io.disconnect();
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [size, opening, drift, place, step]);

  const open = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
      return;
    e.preventDefault();
    e.stopPropagation();
    if (opening || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const centre = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const c = cam.current;
    arriveAt({
      x: c.x + vw / 2 - centre.x,
      y: c.y + vh / 2 - centre.y,
      wide: Boolean(size?.wide),
    });
    setOpening({
      inset: [r.top, vw - r.right, vh - r.bottom, r.left],
      centre,
      cam: { ...c },
      vw,
      vh,
    });
  };

  // The window's own tiles become the full-screen view in place, so nothing already drawn is drawn again.
  useLayoutEffect(() => {
    if (!opening || !stage.current || !layer.current) return;
    const { inset, centre, cam: c } = opening;
    layer.current.style.transform = `translate3d(${centre.x - c.x}px, ${centre.y - c.y}px, 0)`;
    const go = () => router.push(WALL_PATH);
    if (still()) return void go();
    const pressed = inset.map((v) => v + PRESS);
    ui.current?.animate([{}, { opacity: 0, transform: "scale(.96)" }], {
      duration: 180,
      easing: "ease-out",
      fill: "forwards",
    });
    const grow = stage.current.animate(
      [
        {
          clipPath: insetOf(inset, RADIUS),
          easing: "cubic-bezier(.3, 0, .2, 1)",
        },
        {
          clipPath: insetOf(pressed, RADIUS + 4),
          offset: PRESS_MS / (PRESS_MS + GROW_MS),
          easing: springOr(SPRING),
        },
        { clipPath: insetOf([0, 0, 0, 0], 0) },
      ],
      { duration: PRESS_MS + GROW_MS, fill: "forwards" },
    );
    grow.finished.then(go, () => {});
  }, [opening, router]);

  return (
    <section
      aria-labelledby="wall-window-title"
      className="px-3 pt-3 md:px-[clamp(1rem,4vw,5rem)] md:pt-4"
    >
      <div
        ref={box}
        onClick={open}
        onPointerEnter={prime}
        onFocus={prime}
        onTouchStart={prime}
        className="relative mx-auto h-[21rem] max-w-[82rem] cursor-pointer overflow-hidden rounded-[20px] bg-ink-100 md:h-[clamp(24rem,58vh,36rem)]"
      >
        <div
          ref={stage}
          aria-hidden
          className={cn(
            opening ? "fixed inset-0 z-[60] bg-paper" : "absolute inset-0",
          )}
          style={
            opening ? { clipPath: insetOf(opening.inset, RADIUS) } : undefined
          }
        >
          <div
            ref={layer}
            className={cn(
              "absolute h-0 w-0",
              opening ? "left-0 top-0" : "left-1/2 top-1/2",
            )}
          >
            {size &&
              shown.map((t) => (
                <TileImage key={t.key} tile={t} dpr={size.dpr} />
              ))}
          </div>
        </div>
        <div ref={ui} className="pointer-events-none absolute inset-0">
          {step === "microscope" ? (
            <>
              {size && (
                <Microscope
                  ref={scope}
                  tilesIn={lensTiles}
                  box={size}
                  diameter={size.wide ? 270 : 190}
                  start={{
                    x: size.w / 2,
                    y: size.h / 2 - (size.h > 420 ? 24 : 36),
                  }}
                  still={still()}
                />
              )}
              <div className="absolute inset-x-0 bottom-3 flex justify-center px-3 md:bottom-5">
                <LiquidGlass
                  radius={999}
                  refract={false}
                  className="pointer-events-auto flex items-center gap-3 py-1.5 pl-5 pr-1.5 md:gap-5 md:pl-6"
                >
                  <h2
                    id="wall-window-title"
                    className="whitespace-nowrap font-title text-lg leading-none text-ink-900 md:text-[1.375rem]"
                  >
                    Design in Biology
                  </h2>
                  <WallButton onOpen={open} small />
                </LiquidGlass>
              </div>
            </>
          ) : (
            <div className="grid h-full place-items-center p-6">
              <LiquidGlass
                radius={30}
                refract={false}
                className="pointer-events-auto flex flex-col items-center px-8 pb-6 pt-5 text-center md:px-10 md:pb-7 md:pt-6"
              >
                <h2
                  id="wall-window-title"
                  className="font-title text-[1.75rem] leading-tight text-ink-900 md:text-[2.125rem]"
                >
                  Design in Biology
                </h2>
                <WallButton onOpen={open} />
              </LiquidGlass>
            </div>
          )}
          {slow && !opening && (
            <div
              role="status"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto absolute right-3 top-3 flex items-center gap-1 rounded-full bg-paper/90 py-1 pl-3.5 pr-1 font-ui text-xs text-ink-700 shadow-[0_0_0_1px_rgba(26,24,37,.06),0_8px_24px_-10px_rgba(26,24,37,.3)] backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-300 md:right-4 md:top-4"
            >
              Running slowly?
              <button onClick={stepDown} className="ml-1 rounded-full bg-ink-900 px-3 py-1.5 text-paper transition duration-150 ease-out hover:bg-ink-700 active:scale-[.97]">
                Simpler view
              </button>
              <button onClick={keep} aria-label="Keep this view" className="grid h-7 w-7 place-items-center rounded-full text-ink-500 transition duration-150 ease-out hover:bg-ink-100 hover:text-ink-900 active:scale-95">
                <FiX aria-hidden size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function WallButton({
  onOpen,
  small = false,
}: {
  onOpen: (e: MouseEvent) => void;
  small?: boolean;
}) {
  return (
    <Link
      href={WALL_PATH}
      onClick={onOpen}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-ink-900 font-ui text-sm font-medium text-paper transition-[transform,background-color] duration-150 ease-out hover:bg-ink-700 active:scale-[.97]",
        small ? "h-10 px-5" : "mt-4 h-11 px-6",
      )}
    >
      See the wall
    </Link>
  );
}
