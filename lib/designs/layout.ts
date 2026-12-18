// Where every tile sits, in world pixels. Pure, so the wall can ask for any rectangle at any time.
import type { Piece } from "./design";
import { alike } from "./spread";

export type Rect = { x: number; y: number; w: number; h: number };
export type Tile = Rect & { key: string; design: Piece };
export type Metrics = { col: number; gapX: number; gapY: number };

export type Layout = {
  tilesIn: (r: Rect) => Tile[];
  /** null when the wall has no edges. */
  bounds: Rect | null;
  /** One copy of the piece: the one nearest the origin. */
  find: (slug: string) => Tile | undefined;
};

type Placed = { design: Piece; y: number; h: number };
/** `planned` is the height with every stack's first piece in front: what a column's starting offset is based on. */
type Column = { items: Placed[]; height: number; planned: number };

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** A stack keeps its tile whichever of its pieces is in front, so it can change shape in place. */
const idOf = (d: Piece) => (d.stack ? `stack:${d.stack}` : d.slug);

// How far ahead to look for a piece that doesn't match the one it would sit under.
const LOOK_AHEAD = 12;

/** Fills the shortest column first. `mix` lets a piece wait its turn rather than land under one like it. */
function columnsOf(designs: Piece[], count: number, { col, gapY }: Metrics, mix = false): Column[] {
  const heightOf = (d: Piece) => (col * d.image.height) / d.image.width;
  // Columns are planned with a stack's first piece, so bringing another to the front moves only what is below it.
  const stand = (d: Piece) => d.stand ?? d;
  const plan = Array.from({ length: count }, () => ({ designs: [] as Piece[], height: 0 }));
  const queue = [...designs];
  while (queue.length) {
    const column = plan.reduce((a, b) => (b.height < a.height ? b : a));
    const above = column.designs[column.designs.length - 1];
    let next = 0;
    if (mix && above) {
      const cost = queue.slice(0, LOOK_AHEAD).map((d) => alike(stand(d), stand(above)));
      next = cost.indexOf(Math.min(...cost));
    }
    const [design] = queue.splice(next, 1);
    column.designs.push(design);
    column.height += heightOf(stand(design)) + gapY;
  }
  return plan.map(({ designs: own, height: planned }) => {
    const column: Column = { items: [], height: 0, planned };
    for (const design of own) {
      const h = heightOf(design);
      column.items.push({ design, y: column.height, h });
      column.height += h + gapY;
    }
    return column;
  });
}

// Below this a repeating wall is visibly the same few pieces over and over.
const ENOUGH_TO_REPEAT = 14;

/** A wall with no edges. Each column loops at its own height, so there is no seam. */
function endless(designs: Piece[], m: Metrics): Layout {
  const count = Math.max(3, Math.round(Math.sqrt(designs.length * 1.3)));
  const columns = columnsOf(designs, count, m, true);
  const step = m.col + m.gapX;
  // Every copy of a column starts at a different height, so neighbouring copies never line up.
  const shift = (c: number) => mod(Math.sin(c * 127.1 + 11.7) * 43758.5453, 1) * columns[mod(c, count)].planned;

  const tilesIn = (r: Rect) => {
    const tiles: Tile[] = [];
    for (let c = Math.floor((r.x - m.col) / step); c * step < r.x + r.w; c++) {
      const { items, height } = columns[mod(c, count)];
      const top = shift(c);
      for (const { design, y, h } of items) {
        for (let k = Math.ceil((r.y - h - y - top) / height); top + y + k * height < r.y + r.h; k++) {
          tiles.push({ key: `${idOf(design)}:${c}:${k}`, design, x: c * step, y: top + y + k * height, w: m.col, h });
        }
      }
    }
    return tiles;
  };

  const find = (slug: string) => {
    const c = columns.findIndex((col) => col.items.some((i) => i.design.slug === slug));
    const item = columns[c]?.items.find((i) => i.design.slug === slug);
    return item && { key: `${idOf(item.design)}:${c}:0`, design: item.design, x: c * step, y: shift(c) + item.y, w: m.col, h: item.h };
  };

  return { tilesIn, find, bounds: null };
}

/** A plain grid centred on the origin: search results, or a collection still too small to repeat. */
function finite(designs: Piece[], m: Metrics, width: number): Layout {
  const step = m.col + m.gapX;
  const fit = Math.max(2, Math.floor((width - m.gapX) / step));
  const count = Math.max(1, Math.min(designs.length, fit));
  const columns = columnsOf(designs, count, m);
  const left = -(count * step - m.gapX) / 2;
  const tiles = columns.flatMap(({ items }, c) =>
    items.map(({ design, y, h }) => ({ key: `${idOf(design)}:0:0`, design, x: left + c * step, y, w: m.col, h })),
  );
  const bounds = { x: left, y: 0, w: count * step - m.gapX, h: Math.max(0, ...columns.map((c) => c.height - m.gapY)) };
  return {
    bounds,
    find: (slug) => tiles.find((t) => t.design.slug === slug),
    tilesIn: (r) => tiles.filter((t) => t.x < r.x + r.w && t.x + t.w > r.x && t.y < r.y + r.h && t.y + t.h > r.y),
  };
}

/** Whether the layout has edges, and so is fitted to a width. */
export const isBounded = (count: number, filtered: boolean) => filtered || count < ENOUGH_TO_REPEAT;

export const layoutFor = (designs: Piece[], m: Metrics, width: number, filtered: boolean) =>
  isBounded(designs.length, filtered) ? finite(designs, m, width) : endless(designs, m);

/** The wall's tile sizes: wide from 768px up. */
export const METRICS = { wide: { col: 240, gapX: 32, gapY: 44 }, narrow: { col: 158, gapX: 16, gapY: 18 } } as const;
