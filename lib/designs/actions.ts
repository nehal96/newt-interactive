// What can be done to a design. Server-only.
import { slugify } from "@lib/utils";
import { artistSlug } from "./artists";
import { ABOUT, ARTISTS, RESERVED, WALL_PATH, artistPath } from "./design";
import { type DesignRow, type Writable, deleteDesign, getDesign, insertDesign, placeDesign, unplaceDesign, updateDesign } from "./db";
import { MAX_UPLOAD_BYTES, UPLOAD_PREFIX, download, newId, removeImages, storeImage } from "./images";
import { deleteObjects, getObject, headObject } from "./storage";

/** A file the upload page has just put in the bucket, by its key. */
export async function addUpload(key: string) {
  if (!key.startsWith(UPLOAD_PREFIX) || key.includes("..")) throw new Error("Not an upload.");
  const found = await headObject(key);
  if (!found) throw new Error("The upload didn't arrive. Try again.");
  try {
    if (found.size > MAX_UPLOAD_BYTES) throw new Error("That file is over 50 MB.");
    const id = newId();
    return await insertDesign(id, await storeImage(id, await getObject(key), key));
  } catch (e) {
    await deleteObjects([key]).catch(() => null);
    throw e;
  }
}

export async function addFromUrl(imageUrl: string, fields: Writable = {}) {
  const id = newId();
  return insertDesign(id, await storeImage(id, await download(imageUrl)), fields);
}

async function freeSlug(row: DesignRow) {
  const base = slugify([row.title, row.year].filter(Boolean).join(" ")) || row.id;
  if (RESERVED.has(base) || (await getDesign(base))) return `${base}-${row.id.slice(0, 4)}`;
  return base;
}

export async function place(id: string) {
  const row = await getDesign(id);
  if (!row) throw new Error(`No design "${id}".`);
  if (!row.title) throw new Error("It needs a title before it goes on the wall.");
  return placeDesign(row.id, row.slug ?? (await freeSlug(row)));
}

/** Off the wall, or between the inbox and what is set aside. */
export async function takeDown(id: string, to: "inbox" | "later" = "inbox") {
  const row = await getDesign(id);
  if (!row) throw new Error(`No design "${id}".`);
  return unplaceDesign(row.id, to);
}

export async function edit(id: string, fields: Writable) {
  const row = await getDesign(id);
  if (!row) throw new Error(`No design "${id}".`);
  if (row.status === "wall" && fields.title === null) throw new Error("A piece on the wall needs a title.");
  return updateDesign(row.id, fields);
}

export async function remove(id: string) {
  const row = await getDesign(id);
  if (!row) throw new Error(`No design "${id}".`);
  await deleteDesign(row.id);
  await removeImages(row);
  return row;
}

/** Rebuild the wall, the homepage's window onto it, its list pages, and the piece's own and its makers' pages. */
export async function refresh(revalidate: (path: string) => Promise<unknown>, row?: DesignRow) {
  const makers = (row?.makers ?? []).map((m) => artistSlug(m.name)).filter(Boolean);
  const paths = [WALL_PATH, "/", `${WALL_PATH}/${ARTISTS}`, `${WALL_PATH}/${ABOUT}`, ...(row?.slug ? [`${WALL_PATH}/${row.slug}`] : []), ...makers.map(artistPath)];
  await Promise.all(paths.map((p) => revalidate(p).catch(() => null)));
}
