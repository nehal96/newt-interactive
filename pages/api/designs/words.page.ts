// The words a search looks through, by slug, which the wall fetches once someone searches.
import type { NextApiRequest, NextApiResponse } from "next";
import { wordsOf } from "@lib/designs/search";
import { cacheUnder, fullWall } from "@lib/designs/wall";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  const { designs, version } = await fullWall();
  cacheUnder(res, req.query.v === version);
  return res.json(Object.fromEntries(designs.map((d) => [d.slug, wordsOf(d)])));
}
