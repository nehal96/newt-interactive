// Lets the upload page send a file straight to Blob: a function body is capped well below a good scan.
import { type HandleUploadBody, handleUpload } from "@vercel/blob/client";
import type { NextApiRequest, NextApiResponse } from "next";
import { isOwner } from "@lib/designs/auth";
import { IMAGE_TYPES, MAX_UPLOAD_BYTES, UPLOAD_PREFIX } from "@lib/designs/images";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  if (!isOwner(req.headers["x-design-key"])) return res.status(401).json({ error: "Wrong key." });
  try {
    const result = await handleUpload({
      body: req.body as HandleUploadBody,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(UPLOAD_PREFIX)) throw new Error("Wrong folder.");
        return { allowedContentTypes: IMAGE_TYPES, maximumSizeInBytes: MAX_UPLOAD_BYTES, addRandomSuffix: true };
      },
    });
    return res.json(result);
  } catch (e) {
    return res.status(400).json({ error: (e as Error).message });
  }
}
