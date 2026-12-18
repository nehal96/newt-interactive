// What we hold about each artist on the wall, which the wall fetches when an artist or the list of artists opens.
import type { NextApiRequest, NextApiResponse } from "next";
import { allArtistInfo } from "@lib/designs/artist-info";
import { artistsOf } from "@lib/designs/artists";
import { wallDesigns } from "@lib/designs/db";
import { toDesign } from "@lib/designs/design";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=600");
  const [info, rows] = await Promise.all([allArtistInfo(), wallDesigns()]);
  const onWall = artistsOf(rows.map(toDesign));
  return res.json(info.filter((a) => onWall.has(a.slug)));
}
