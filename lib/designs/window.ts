// The tiles the homepage's window onto the wall can show, cut from the wall's own layout. Server-only.
import { wallDesigns } from "./db";
import { type DesignImage, toDesign, toPiece } from "./design";
import { METRICS, type Rect, layoutFor } from "./layout";
import { arrange, seriesOf } from "./series";
import { spread } from "./spread";

export type WindowTile = { key: string; x: number; y: number; w: number; h: number; image: DesignImage };
export type WindowTiles = { wide: WindowTile[]; narrow: WindowTile[] };

// Around the wall's centre: the window drifts within this, and opening it fills the screen from wherever it sits.
// A hundredth of a pixel is far below what the handoff can show, and the page carries a third fewer bytes.
const round = (v: number) => Math.round(v * 100) / 100;

const REACH = { wide: { x: 1500, y: 1800 }, narrow: { x: 620, y: 1350 } };

export async function windowTiles(): Promise<WindowTiles> {
  const pieces = spread((await wallDesigns()).map(toDesign).map(toPiece));
  // Must match the wall's own first view, or the window opens onto different tiles.
  const onWall = arrange(pieces, seriesOf(pieces), new Map());
  const cut = (size: keyof typeof METRICS) => {
    const r: Rect = { x: -REACH[size].x, y: -REACH[size].y, w: 2 * REACH[size].x, h: 2 * REACH[size].y };
    return layoutFor(onWall, METRICS[size], r.w, false)
      .tilesIn(r)
      .map(({ key, x, y, w, h, design }) => ({ key, x: round(x), y: round(y), w, h: round(h), image: design.image }));
  };
  return { wide: cut("wide"), narrow: cut("narrow") };
}
