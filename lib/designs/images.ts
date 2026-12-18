// Originals, resized copies and palettes for Design in Biology. Server-only.
import crypto from "node:crypto";
import sharp from "sharp";
import type { DesignRow, StoredImage } from "./db";
import { deleteObjects, getObject, keyOf, putObject } from "./storage";

// 480 is what a wall tile needs on almost every phone and laptop, so it carries most of the page's weight.
const WIDTHS = [320, 480, 640, 1280, 2048];
const QUALITY = (width: number) => (width <= 480 ? 74 : 82);
const MIN_SIDE = 200;
const KEEP_AS_IS_BYTES = 12 * 1024 * 1024;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128 Safari/537.36";

export const UPLOAD_PREFIX = "designs/originals/";
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const newId = () => crypto.randomBytes(5).toString("hex");

export async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" }).catch(() => null);
  if (!res?.ok) throw new Error(`Couldn't fetch ${url}${res ? ` (${res.status})` : ""}.`);
  return Buffer.from(await res.arrayBuffer());
}

const toHex = (rgb: number[]) => "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

/** The four colours covering the most area, then up to two vivid accents too small to make that list. */
export async function paletteOf(buf: Buffer): Promise<string[]> {
  const { data } = await sharp(buf).flatten({ background: "#fff" }).resize(96, 96, { fit: "fill" }).toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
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
export async function renditions(original: Buffer) {
  // rotate() bakes in the camera's orientation, so width and height are the ones a viewer sees.
  const upright = await sharp(original).rotate().toBuffer();
  const { width = 0, height = 0 } = await sharp(upright).metadata();
  if (Math.min(width, height) < MIN_SIDE) throw new Error(`Too small to show: ${width}×${height}.`);
  const widths = WIDTHS.filter((w) => w < width);
  if (widths.length < WIDTHS.length) widths.push(width);
  const files = await Promise.all(
    widths.map(async (w) => ({ w, buf: await sharp(upright).resize({ width: w }).webp({ quality: QUALITY(w), effort: 6 }).toBuffer() })),
  );
  const { dominant } = await sharp(upright).stats();
  return { width, height, widths, files, color: toHex([dominant.r, dominant.g, dominant.b]), palette: await paletteOf(upright) };
}

/**
 * The copy to keep. Museum scans run to 90 MB each and would fill the store within a few dozen pieces, and browsers
 * can't open a TIFF, so both are kept as a full-size JPEG instead.
 */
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
  const [originalKey] = await Promise.all([
    uploadedKey ?? putObject(`${UPLOAD_PREFIX}${id}-${hash}.${format}`, kept, `image/${format === "heif" ? "avif" : format}`),
    ...r.files.map((f) => putObject(`${base}-${f.w}.webp`, f.buf, "image/webp")),
  ]);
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

/** Reads a stored file straight from the bucket, so it works before the images domain is live. */
export async function readStored(value: string) {
  const key = keyOf(value);
  return key === null ? download(value) : getObject(key);
}

/** A JPEG big enough for the model to read the type on it. */
export async function preview(row: DesignRow) {
  const w = row.image_widths.find((x) => x >= 1280) ?? row.image_widths[row.image_widths.length - 1];
  const buf = await readStored(`${row.image_base}-${w}.webp`);
  return (await sharp(buf).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()).toString("base64");
}
