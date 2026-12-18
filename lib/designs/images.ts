// Originals, resized copies and palettes for Design in Biology. Server-only.
import crypto from "node:crypto";
import sharp, { type Sharp } from "sharp";
import type { DesignRow, StoredImage } from "./db";
import { deleteObjects, getObject, keyOf, putObject } from "./storage";

const WIDTHS = [320, 480, 640, 1280, 2048];
const QUALITY = (width: number) => (width <= 480 ? 74 : 82);
const MIN_SIDE = 200;
const KEEP_AS_IS_BYTES = 12 * 1024 * 1024;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128 Safari/537.36";

export const UPLOAD_PREFIX = "designs/originals/";
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const newId = () => crypto.randomBytes(5).toString("hex");

const DOWNLOAD_MS = 30_000;
const MAX_DOWNLOAD_BYTES = 120 * 1024 * 1024;

export async function download(url: string): Promise<Buffer> {
  if (!/^https:\/\//i.test(url)) throw new Error(`Only https URLs can be fetched: ${url}`);
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(DOWNLOAD_MS) }).catch(() => null);
  if (!res?.ok || !res.body) throw new Error(`Couldn't fetch ${url}${res ? ` (${res.status})` : ""}.`);
  if (Number(res.headers.get("content-length")) > MAX_DOWNLOAD_BYTES) throw new Error(`Too big to fetch: ${url}`);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_DOWNLOAD_BYTES) throw new Error(`Too big to fetch: ${url}`);
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

const toHex = (rgb: number[]) => "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

/** The four colours covering the most area, then up to two vivid accents too small to make that list. */
async function paletteOf(img: Sharp): Promise<string[]> {
  const { data } = await img.clone().flatten({ background: "#fff" }).resize(96, 96, { fit: "fill" }).toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const bins = new Map<number, { n: number; sum: number[] }>();
  for (let i = 0; i < data.length; i += 3) {
    const key = ((data[i] >> 5) << 10) | ((data[i + 1] >> 5) << 5) | (data[i + 2] >> 5);
    const bin = bins.get(key) ?? { n: 0, sum: [0, 0, 0] };
    bin.n++;
    for (let c = 0; c < 3; c++) bin.sum[c] += data[i + c];
    bins.set(key, bin);
  }
  const groups: { n: number; rgb: number[] }[] = [];
  for (const { n, sum } of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const rgb = sum.map((s) => s / n);
    const near = groups.find((g) => Math.hypot(...g.rgb.map((c, i) => c - rgb[i])) < 64);
    if (near) near.n += n;
    else groups.push({ n, rgb });
  }
  const total = data.length / 3;
  const chroma = (g: { rgb: number[] }) => Math.max(...g.rgb) - Math.min(...g.rgb);
  const byArea = groups.sort((a, b) => b.n - a.n).filter((g, i) => i === 0 || g.n / total > 0.015);
  const main = byArea.slice(0, 4);
  const accents = groups
    .filter((g) => !main.includes(g) && g.n / total > 0.004 && chroma(g) > 100)
    .sort((a, b) => chroma(b) - chroma(a))
    .slice(0, 2);
  return [...main, ...accents].map((g) => toHex(g.rgb));
}

/** Every size the wall needs, in memory. */
async function renditions(original: Buffer) {
  const meta = await sharp(original).metadata();
  // EXIF orientations 5 to 8 turn the picture on its side, so the width a viewer sees is the stored height.
  const sideways = (meta.orientation ?? 1) >= 5;
  const width = (sideways ? meta.height : meta.width) ?? 0;
  const height = (sideways ? meta.width : meta.height) ?? 0;
  if (Math.min(width, height) < MIN_SIDE) throw new Error(`Too small to show: ${width}×${height}.`);
  const upright = sharp(original).rotate();
  const widths = WIDTHS.filter((w) => w < width);
  if (widths.length < WIDTHS.length) widths.push(width);
  const files = await Promise.all(
    widths.map(async (w) => ({ w, buf: await upright.clone().resize({ width: w }).webp({ quality: QUALITY(w), effort: 6 }).toBuffer() })),
  );
  const { dominant } = await upright.clone().stats();
  return { width, height, widths, files, color: toHex([dominant.r, dominant.g, dominant.b]), palette: await paletteOf(upright) };
}

/** The copy to keep: a TIFF (which browsers can't open) or anything over KEEP_AS_IS_BYTES becomes a full-size JPEG. */
async function toKeep(original: Buffer) {
  const { format } = await sharp(original).metadata();
  if (format !== "tiff" && original.length <= KEEP_AS_IS_BYTES) return original;
  return sharp(original).rotate().flatten({ background: "#fff" }).toColourspace("srgb").jpeg({ quality: 92, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
}

/**
 * Stores the original and every size, and returns keys, not URLs. Pass `uploadedKey` when the file is already in the
 * bucket under `designs/originals/`, which is where the upload page sends it.
 */
export async function storeImage(id: string, original: Buffer, uploadedKey?: string): Promise<StoredImage> {
  const r = await renditions(original);
  const hash = crypto.createHash("sha1").update(original).digest("hex").slice(0, 8);
  const kept = uploadedKey ? original : await toKeep(original);
  const { format } = await sharp(kept).metadata();
  const base = `designs/${id}-${hash}`;
  const puts = await Promise.allSettled([
    uploadedKey ?? putObject(`${UPLOAD_PREFIX}${id}-${hash}.${format}`, kept, `image/${format === "heif" ? "avif" : format}`),
    ...r.files.map((f) => putObject(`${base}-${f.w}.webp`, f.buf, "image/webp")),
  ]);
  const failed = puts.find((p): p is PromiseRejectedResult => p.status === "rejected");
  if (failed) {
    const stored = puts.flatMap((p) => (p.status === "fulfilled" && p.value !== uploadedKey ? [p.value] : []));
    await deleteObjects(stored).catch(() => null);
    throw failed.reason;
  }
  const originalKey = (puts[0] as PromiseFulfilledResult<string>).value;
  return {
    original_url: originalKey,
    image_base: base,
    image_widths: r.widths,
    image_width: r.width,
    image_height: r.height,
    color: r.color,
    palette: r.palette,
  };
}

const MOTION_TYPES = { mp4: "video/mp4", webm: "video/webm", gif: "image/gif" } as const;

function motionKind(buf: Buffer): keyof typeof MOTION_TYPES {
  if (buf.toString("latin1", 4, 8) === "ftyp") return "mp4";
  if (buf.readUInt32BE(0) === 0x1a45dfa3) return "webm";
  if (buf.toString("latin1", 0, 4) === "GIF8") return "gif";
  throw new Error("Not an MP4, WebM or GIF.");
}

/** Keeps an animation exactly as its source serves it, and returns its key. */
export async function storeMotion(id: string, buf: Buffer) {
  const kind = motionKind(buf);
  const hash = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 8);
  return putObject(`designs/motion/${id}-${hash}.${kind}`, buf, MOTION_TYPES[kind]);
}

export const removeImages = (row: DesignRow) =>
  deleteObjects([row.original_url, ...(row.motion_url ? [row.motion_url] : []), ...(row.video_url ? [row.video_url] : []), ...row.image_widths.map((w) => `${row.image_base}-${w}.webp`)]);

/** Reads a stored file straight from the bucket rather than through the images domain. */
export const readStored = (value: string) => getObject(keyOf(value));

/** A JPEG big enough for the model to read the type on it. */
export async function preview(row: DesignRow) {
  const w = row.image_widths.find((x) => x >= 1280) ?? row.image_widths[row.image_widths.length - 1];
  const buf = await readStored(`${row.image_base}-${w}.webp`);
  return (await sharp(buf).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()).toString("base64");
}
