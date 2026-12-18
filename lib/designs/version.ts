// Names the collection's current contents, so its details can be cached for good under that name. Server-only.
import crypto from "node:crypto";
import type { Design } from "./design";

export const versionOf = (designs: Design[]) => crypto.createHash("sha1").update(JSON.stringify(designs)).digest("hex").slice(0, 12);
