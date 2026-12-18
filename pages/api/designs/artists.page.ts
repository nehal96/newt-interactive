// What we hold about each artist, which the wall fetches when an artist or the list of artists opens.
import type { NextApiRequest, NextApiResponse } from "next";
import { allArtistInfo } from "@lib/designs/artist-info";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=600");
  return res.json(await allArtistInfo());
}
