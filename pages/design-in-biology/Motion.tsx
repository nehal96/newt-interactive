// An open piece's animation: it plays once over its still, then waits for the reader.
import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { FiPause, FiPlay, FiRotateCcw } from "react-icons/fi";
import { cn } from "@lib/utils";
import { still } from "@lib/spring";

type State = "loading" | "playing" | "paused" | "ended";

/** Sits inside the open tile, so it is sized and placed by the wall's camera. */
export function MotionVideo({ src, onState }: { src: string; onState: (s: State) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const v = video.current!;
    if (still()) return onState("paused");
    // Autoplay may be refused (low-power mode); the button is then a plain play.
    v.play().catch(() => onState("paused"));
  }, [onState]);
  return (
    <video
      ref={video}
      data-motion
      src={src}
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      onPlaying={() => {
        setShown(true);
        onState("playing");
      }}
      onPause={(e) => !e.currentTarget.ended && onState("paused")}
      onEnded={() => onState("ended")}
      className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-300", shown ? "opacity-100" : "opacity-0")}
    />
  );
}

const ICONS = { playing: FiPause, paused: FiPlay, ended: FiRotateCcw, loading: FiPause };
const LABELS = { playing: "Pause", paused: "Play", ended: "Play again", loading: "Pause" };

/**
 * Sits in the open tile's corner but keeps its size on screen at any zoom: the wall's layer sets `--z`.
 * Presses stop here, so they neither drag the wall nor close the piece.
 */
export function MotionButton({ state, tile }: { state: State; tile: HTMLElement | null }) {
  const Icon = ICONS[state];
  const stop = (e: PointerEvent | MouseEvent) => e.stopPropagation();
  const press = () => {
    const v = tile?.querySelector<HTMLVideoElement>("video[data-motion]");
    if (!v) return;
    if (state === "playing" || state === "loading") return v.pause();
    if (state === "ended") v.currentTime = 0;
    v.play().catch(() => {});
  };
  return (
    <div className="absolute bottom-0 right-0 origin-bottom-right" style={{ transform: "scale(calc(1 / var(--z, 1)))" }}>
      <button
        onPointerDown={stop}
        onClick={(e) => {
          stop(e);
          press();
        }}
        aria-label={LABELS[state]}
        className={cn(
          "m-3 grid h-10 w-10 place-items-center rounded-full bg-ink-900/20 text-white/90 backdrop-blur-[10px] backdrop-saturate-150",
          "shadow-[inset_0_0_0_1px_rgba(255,255,255,.22),inset_0_1px_0_rgba(255,255,255,.3)]",
          "transition duration-150 ease-out hover:bg-ink-900/35 hover:text-white active:scale-95 animate-in fade-in",
        )}
      >
        <Icon aria-hidden size={16} className={cn("drop-shadow-[0_1px_1px_rgba(0,0,0,.35)]", state === "paused" && "translate-x-px")} />
      </button>
    </div>
  );
}

// Pieces that have already played on the wall this visit. A tile is unmounted when it leaves the view, so this outlives it.
const played = new Set<string>();

/**
 * On a resting tile: plays once, the first time most of the tile is in view, then holds its last frame. Downloads nothing
 * until then.
 */
export function WallMotion({ src }: { src: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"waiting" | "playing" | "done">(() => (played.has(src) ? "done" : "waiting"));
  useEffect(() => {
    const v = video.current;
    if (!v || state !== "waiting" || still()) return;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        seen.disconnect();
        played.add(src);
        v.play().catch(() => {});
      },
      { threshold: 0.6 },
    );
    seen.observe(v);
    return () => seen.disconnect();
  }, [src, state]);
  // Played on an earlier mount: the still is what shows.
  if (state === "done" && !video.current) return null;
  return (
    <video
      ref={video}
      src={src}
      muted
      playsInline
      preload="none"
      disablePictureInPicture
      aria-hidden
      onPlaying={() => setState("playing")}
      onEnded={() => setState("done")}
      className={cn("pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300", state === "waiting" ? "opacity-0" : "opacity-100")}
    />
  );
}

/** Marks a thumbnail whose piece moves. */
export function MovesBadge({ className }: { className?: string }) {
  return (
    <span title="Animated" className={cn("grid h-6 w-6 place-items-center rounded-full bg-ink-900/70 text-paper backdrop-blur-md", className)}>
      <FiPlay aria-label="Animated" size={11} className="translate-x-px" />
    </span>
  );
}

export type { State as MotionState };
