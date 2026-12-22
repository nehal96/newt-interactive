// What the wall needs to know about every piece beyond its tile: enough to filter it, name its makers and search its words with.
import type { NextApiRequest, NextApiResponse } from "next";
import { toFacts } from "@lib/designs/design";
import { cacheUnder, lightWall } from "@lib/designs/wall";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  const { designs, version } = await lightWall();
  cacheUnder(res, req.query.v === version);
  return res.json(designs.map(toFacts));
}
