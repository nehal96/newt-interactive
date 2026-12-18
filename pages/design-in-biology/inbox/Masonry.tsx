import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@lib/utils";

type Item = { key: string; ratio: number; node: ReactNode };

// Room a caption takes under a tile, as a share of the column's width.
const CAPTION = 0.22;

/** Columns that fill shortest first, so the order still reads left to right: as many as fit at `min` pixels, never fewer than two. */
export function Masonry({ items, min, className }: { items: Item[]; min: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(4);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setCount(Math.max(2, Math.floor(el.clientWidth / min)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);

  const cols: Item[][] = Array.from({ length: count }, () => []);
  const heights = new Array(count).fill(0);
  for (const item of items) {
    const i = heights.indexOf(Math.min(...heights));
    cols[i].push(item);
    heights[i] += 1 / item.ratio + CAPTION;
  }
  return (
    <div ref={box} className={cn("flex items-start gap-x-4 sm:gap-x-5", className)}>
      {cols.map((col, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-y-6">
          {col.map((c) => (
            <div key={c.key}>{c.node}</div>
          ))}
        </div>
      ))}
    </div>
  );
}
