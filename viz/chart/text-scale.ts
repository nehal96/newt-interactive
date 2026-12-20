import { type CSSProperties, type RefObject, useEffect, useState } from "react";

/**
 * An SVG's text is set in viewBox units, so it shrinks with the drawing on a
 * phone. This returns how much to enlarge it to keep its design size, never
 * below 1 and capped at `max` so labels don't outgrow the margins.
 */
export function useTextScale(
  ref: RefObject<SVGSVGElement | null>,
  viewBoxWidth: number,
  max = 1.6
) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width > 0) setScale(Math.min(max, Math.max(1, viewBoxWidth / width)));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [ref, viewBoxWidth, max]);

  return scale;
}

/** A text size that follows the enclosing SVG's `--text-scale`. */
export const scaledFont = (size: number): CSSProperties => ({
  fontSize: `calc(${size}px * var(--text-scale, 1))`,
});
