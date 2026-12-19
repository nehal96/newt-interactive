// Everything a card and the search need, which the wall fetches once it is up.
import type { NextApiRequest, NextApiResponse } from "next";
import { fullWall } from "@lib/designs/wall";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  const { designs, version } = await fullWall();
  // A page from just before or after an edit names another version: answer it, but don't let that answer stick.
  const current = req.query.v === version;
  res.setHeader("Cache-Control", current ? "public, max-age=31536000, s-maxage=31536000, immutable" : "public, s-maxage=30");
  return res.json(designs);
}
