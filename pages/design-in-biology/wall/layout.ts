// Where every tile sits, in world pixels. Pure, so the wall can ask for any rectangle at any time.
import type { Design } from "@lib/designs/design";

export type Rect = { x: number; y: number; w: number; h: number };
export type Tile = Rect & { key: string; design: Design };
export type Metrics = { col: number; gapX: number; gapY: number };

export type Layout = {
  tilesIn: (r: Rect) => Tile[];
  /** null when the wall has no edges. */
  bounds: Rect | null;
  /** One copy of the piece: the one nearest the origin. */
  find: (slug: string) => Tile | undefined;
};

type Placed = { design: Design; y: number; h: number };
type Column = { items: Placed[]; height: number };

const mod = (a: number, n: number) => ((a % n) + n) % n;

function columnsOf(designs: Design[], count: number, { col, gapY }: Metrics): Column[] {
  const columns: Column[] = Array.from({ length: count }, () => ({ items: [], height: 0 }));
  for (const design of designs) {
    const column = columns.reduce((a, b) => (b.height < a.height ? b : a));
    const h = (col * design.image.height) / design.image.width;
    column.items.push({ design, y: column.height, h });
    column.height += h + gapY;
  }
  return columns;
}

// Below this a repeating wall is visibly the same few pieces over and over.
const ENOUGH_TO_REPEAT = 14;

/** A wall with no edges. Each column loops at its own height, so there is no seam. */
function endless(designs: Design[], m: Metrics): Layout {
  const count = Math.max(3, Math.round(Math.sqrt(designs.length * 1.3)));
  const columns = columnsOf(designs, count, m);
  const step = m.col + m.gapX;
  // Every copy of a column starts at a different height, so neighbouring copies never line up.
  const shift = (c: number) => mod(Math.sin(c * 127.1 + 11.7) * 43758.5453, 1) * columns[mod(c, count)].height;

  const tilesIn = (r: Rect) => {
    const tiles: Tile[] = [];
    for (let c = Math.floor((r.x - m.col) / step); c * step < r.x + r.w; c++) {
      const { items, height } = columns[mod(c, count)];
      const top = shift(c);
      for (const { design, y, h } of items) {
        for (let k = Math.ceil((r.y - h - y - top) / height); top + y + k * height < r.y + r.h; k++) {
          tiles.push({ key: `${design.slug}:${c}:${k}`, design, x: c * step, y: top + y + k * height, w: m.col, h });
        }
      }
    }
    return tiles;
  };

  const find = (slug: string) => {
    const c = columns.findIndex((col) => col.items.some((i) => i.design.slug === slug));
    const item = columns[c]?.items.find((i) => i.design.slug === slug);
    return item && { key: `${slug}:${c}:0`, design: item.design, x: c * step, y: shift(c) + item.y, w: m.col, h: item.h };
  };

  return { tilesIn, find, bounds: null };
}

/** A plain grid centred on the origin: search results, or a collection still too small to repeat. */
function finite(designs: Design[], m: Metrics, width: number): Layout {
  const step = m.col + m.gapX;
  const fit = Math.max(2, Math.floor((width - m.gapX) / step));
  const count = Math.max(1, Math.min(designs.length, fit));
  const columns = columnsOf(designs, count, m);
  const left = -(count * step - m.gapX) / 2;
  const tiles = columns.flatMap(({ items }, c) =>
    items.map(({ design, y, h }) => ({ key: `${design.slug}:0:0`, design, x: left + c * step, y, w: m.col, h })),
  );
  const bounds = { x: left, y: 0, w: count * step - m.gapX, h: Math.max(0, ...columns.map((c) => c.height - m.gapY)) };
  return {
    bounds,
    find: (slug) => tiles.find((t) => t.design.slug === slug),
    tilesIn: (r) => tiles.filter((t) => t.x < r.x + r.w && t.x + t.w > r.x && t.y < r.y + r.h && t.y + t.h > r.y),
  };
}

export const layoutFor = (designs: Design[], m: Metrics, width: number, filtered: boolean) =>
  filtered || designs.length < ENOUGH_TO_REPEAT ? finite(designs, m, width) : endless(designs, m);
