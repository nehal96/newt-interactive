// What we hold about each artist on the wall, which the wall fetches when an artist or the list of artists opens.
import type { NextApiRequest, NextApiResponse } from "next";
import { allArtistInfo } from "@lib/designs/artist-info";
import { artistsOf } from "@lib/designs/artists";
import { lightWall } from "@lib/designs/wall";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=600, stale-while-revalidate=86400");
  const [info, { designs }] = await Promise.all([allArtistInfo(), lightWall()]);
  const onWall = artistsOf(designs);
  return res.json(info.filter((a) => onWall.has(a.slug)));
}
