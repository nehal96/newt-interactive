// One piece's full record, which its card fetches.
import type { NextApiRequest, NextApiResponse } from "next";
import { cacheUnder, wallDesign, wallVersion } from "@lib/designs/wall";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  const { slug, v } = req.query;
  if (typeof slug !== "string") return res.status(400).json({ error: "Which piece?" });
  const [version, design] = await Promise.all([wallVersion(), wallDesign(slug)]);
  if (!design) return res.status(404).json({ error: "Not on the wall." });
  cacheUnder(res, v === version);
  return res.json(design);
}
