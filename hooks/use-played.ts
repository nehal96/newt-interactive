import { type RefObject, useEffect, useRef, useState } from "react";

const PLAY_MS = 1000;
const REWIND_MS = 350;

/** Runs 0 → 1 while `on` and back to 0 after. Without a mouse, it plays once as the element reaches mid-screen. */
export function usePlayed(ref: RefObject<Element | null>, on: boolean) {
  const [p, setP] = useState(0);
  const at = useRef(0);
  const [met, setMet] = useState(false);
  const playing = on || met;

  useEffect(() => {
    const el = ref.current;
    if (!el || !matchMedia("(hover: none)").matches) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setMet(true);
      io.disconnect();
    }, { rootMargin: "-35% 0px -35% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  useEffect(() => {
    const to = playing ? 1 : 0;
    if (at.current === to) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      at.current = to;
      setP(to);
      return;
    }
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const by = (now - last) / (playing ? PLAY_MS : -REWIND_MS);
      last = now;
      at.current = Math.min(1, Math.max(0, at.current + by));
      setP(at.current);
      if (at.current !== to) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return p;
}
