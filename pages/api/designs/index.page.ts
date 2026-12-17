// The inbox's own API: list, add, edit, place and delete designs.
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { addFromUrl, addUpload, edit, place, refresh, remove, takeDown } from "@lib/designs/actions";
import { isOwner } from "@lib/designs/auth";
import { type DesignRow, inboxDesigns, laterDesigns, wallDesigns } from "@lib/designs/db";
import { listFinds } from "@lib/designs/finds";
import { FIELDS } from "@lib/designs/schema";

export const config = { maxDuration: 60 };

const ADD = z.union([z.object({ upload: z.string().min(1) }), z.object({ imageUrl: z.string().url() })]);
const EDIT = z.object({ id: z.string(), fields: FIELDS.optional(), status: z.enum(["inbox", "later", "wall"]).optional() });

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!isOwner(req.headers["x-design-key"])) return res.status(401).json({ error: "Wrong key." });
  const changed = (row?: DesignRow) => refresh((p) => res.revalidate(p), row);
  try {
    switch (req.method) {
      case "GET": {
        const [finds, wanted, inbox, later, wall] = await Promise.all([listFinds("new"), listFinds("wanted"), inboxDesigns(), laterDesigns(), wallDesigns()]);
        return res.json({ finds, wanted, inbox, later, wall: wall.reverse() });
      }
      case "POST": {
        const body = ADD.parse(req.body);
        return res.json("upload" in body ? await addUpload(body.upload) : await addFromUrl(body.imageUrl));
      }
      case "PATCH": {
        const { id, fields, status } = EDIT.parse(req.body);
        let row = fields ? await edit(id, fields) : undefined;
        if (status) row = await (status === "wall" ? place(id) : takeDown(id, status));
        if (row?.slug) await changed(row);
        return res.json(row);
      }
      case "DELETE": {
        const row = await remove(z.string().parse(req.query.id));
        if (row.slug) await changed(row);
        return res.json({ removed: row.id });
      }
      default:
        return res.status(405).end();
    }
  } catch (e) {
    const message = e instanceof z.ZodError ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : (e as Error).message;
    return res.status(400).json({ error: message });
  }
}
