// Picking from finds: which to send to the inbox, which to skip.
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { isOwner } from "@lib/designs/auth";
import { DECISIONS, decideFinds } from "@lib/designs/finds";

const DECIDE = z.object({ ids: z.array(z.string()).min(1), decision: z.enum(DECISIONS) });

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!isOwner(req.headers["x-design-key"])) return res.status(401).json({ error: "Wrong key." });
  if (req.method !== "PATCH") return res.status(405).end();
  const body = DECIDE.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Bad request." });
  return res.json(await decideFinds(body.data.ids, body.data.decision));
}
