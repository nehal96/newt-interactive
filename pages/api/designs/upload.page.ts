// Hands the upload page a short-lived link to put one file straight into the bucket: a function body is capped well
// below a good scan.
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { isOwner } from "@lib/designs/auth";
import { IMAGE_TYPES, MAX_UPLOAD_BYTES, UPLOAD_PREFIX, newId } from "@lib/designs/images";
import { uploadUrl } from "@lib/designs/storage";

const ASK = z.object({ name: z.string().min(1), type: z.enum(IMAGE_TYPES as [string, ...string[]]), size: z.number().int().positive().max(MAX_UPLOAD_BYTES) });

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  if (!isOwner(req.headers["x-design-key"])) return res.status(401).json({ error: "Wrong key." });
  const parsed = ASK.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Only JPEG, PNG, WebP, AVIF or GIF images up to 50 MB." });
  const { name, type } = parsed.data;
  const safe = name.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "upload";
  const key = `${UPLOAD_PREFIX}${newId()}-${safe}.${type.split("/")[1]}`;
  try {
    return res.json({ key, url: await uploadUrl(key, type) });
  } catch (e) {
    return res.status(500).json({ error: (e as Error).message });
  }
}
