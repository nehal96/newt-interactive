// The wall as its pages and APIs read it, fetched again only when the wall has changed. Server-only.
import crypto from "node:crypto";
import type { NextApiResponse } from "next";
import { type DesignRow, getWallDesign, lightWallDesigns, wallDesigns, wallStamp } from "./db";
import { type Design, toDesign } from "./design";
import { publicUrl } from "./storage";

export type Wall = {
  /** Names the wall's current contents, so its details can be cached for good under that name. */
  version: string;
  designs: Design[];
  /** When each piece last changed, by slug. */
  changed: Map<string, string>;
};

// Images are served from IMAGES_URL, so a move there must name a new version too.
const versionOf = (stamp: string) => crypto.createHash("sha1").update(`${stamp} ${publicUrl("")}`).digest("hex").slice(0, 12);

export const wallVersion = async () => versionOf(await wallStamp());

/**
 * Lets an answer be kept for good under the version it was asked for by. A page from just before or after an edit names
 * another version: it is answered, but that answer mustn't stick.
 */
export const cacheUnder = (res: NextApiResponse, current: boolean) =>
  res.setHeader("Cache-Control", current ? "public, max-age=31536000, s-maxage=31536000, immutable" : "public, s-maxage=30");

/** Holds one read per stamp for as long as this server instance lives, so a burst of requests costs one read. */
function held(read: () => Promise<DesignRow[]>) {
  let last: { stamp: string; wall: Promise<Wall> } | undefined;
  return async (): Promise<Wall> => {
    const stamp = await wallStamp();
    if (last?.stamp !== stamp) {
      const wall = read().then((rows) => ({
        version: versionOf(stamp),
        designs: rows.map(toDesign),
        changed: new Map(rows.map((r) => [r.slug!, r.updated_at])),
      }));
      last = { stamp, wall };
      wall.catch(() => {
        if (last?.wall === wall) last = undefined;
      });
    }
    return last.wall;
  };
}

/** Every piece with what draws its tile, names its makers and filters it; a card's own words are left empty. */
export const lightWall = held(lightWallDesigns);

/** Every piece in full. */
export const fullWall = held(wallDesigns);

export const wallDesign = async (slug: string) => {
  const row = await getWallDesign(slug);
  return row ? toDesign(row) : null;
};
