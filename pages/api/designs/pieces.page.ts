// The wall's tiles, for the pages that don't carry them.
import type { NextApiRequest, NextApiResponse } from "next";
import { toPiece } from "@lib/designs/design";
import { spread } from "@lib/designs/spread";
import { lightWall } from "@lib/designs/wall";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  const { designs, version } = await lightWall();
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=600");
  return res.json({ version, pieces: spread(designs.map(toPiece)) });
}
