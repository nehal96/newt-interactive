// What the upload page and the connector can do to a design. Server-only.
import { slugify } from "@lib/utils";
import { WALL_PATH } from "./design";
import { type DesignRow, type Writable, deleteDesign, getDesign, insertDesign, placeDesign, unplaceDesign, updateDesign } from "./db";
import { UPLOAD_PREFIX, download, newId, removeImages, storeImage } from "./images";

// Segments under WALL_PATH that are pages, not pieces.
const RESERVED = new Set(["inbox"]);

/** A file the upload page has just put in our own Blob store. */
export async function addUpload(blobUrl: string) {
  const url = new URL(blobUrl);
  if (!url.hostname.endsWith(".public.blob.vercel-storage.com") || !url.pathname.startsWith(`/${UPLOAD_PREFIX}`)) {
    throw new Error("Not an upload.");
  }
  const id = newId();
  return insertDesign(id, await storeImage(id, await download(blobUrl), blobUrl));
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

export async function takeDown(id: string) {
  const row = await getDesign(id);
  if (!row) throw new Error(`No design "${id}".`);
  return unplaceDesign(row.id);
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

/** Rebuild the wall, and the piece's own page when it has one. */
export async function refresh(revalidate: (path: string) => Promise<unknown>, row?: DesignRow) {
  const paths = [WALL_PATH, ...(row?.slug ? [`${WALL_PATH}/${row.slug}`] : [])];
  await Promise.all(paths.map((p) => revalidate(p).catch(() => null)));
}
