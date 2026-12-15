// The design wall's image bucket: Cloudflare R2, reached through its S3 API. Server-only.
import { AwsClient } from "aws4fetch";
import { del as delBlob } from "@vercel/blob";

// The database stores keys ("designs/ab12-480.webp"). Pieces stored before the move hold full Vercel Blob URLs, which
// still resolve and delete correctly, so a row is never wrong in either form.
const isUrl = (v: string) => /^https?:\/\//.test(v);

function need(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set. See docs/design-wall/cloudflare.md.`);
  return v;
}

/** Where visitors load images from. Changing this one setting moves the whole wall to another domain. */
const imagesUrl = () => need("IMAGES_URL").replace(/\/+$/, "");

export const publicUrl = (stored: string) => (isUrl(stored) ? stored : `${imagesUrl()}/${stored}`);

/** The key behind a stored value or a public URL, or null for a file still in Vercel Blob. */
export function keyOf(value: string) {
  if (!isUrl(value)) return value;
  const base = process.env.IMAGES_URL?.replace(/\/+$/, "");
  return base && value.startsWith(`${base}/`) ? value.slice(base.length + 1) : null;
}

let client: AwsClient | undefined;
const r2 = () =>
  (client ??= new AwsClient({ accessKeyId: need("R2_ACCESS_KEY_ID"), secretAccessKey: need("R2_SECRET_ACCESS_KEY"), service: "s3", region: "auto" }));

const endpoint = (key = "") =>
  `https://${need("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com/${need("R2_BUCKET")}${key ? "/" + key.split("/").map(encodeURIComponent).join("/") : ""}`;

async function ok(res: Response, what: string) {
  if (res.ok) return res;
  const body = await res.text().catch(() => "");
  const code = body.match(/<Code>([^<]+)/)?.[1];
  throw new Error(`R2 ${what} failed (${res.status}${code ? ` ${code}` : ""}).`);
}

// Every key carries a content hash, so a file at a given key never changes.
const FOREVER = "public, max-age=31536000, immutable";

export async function putObject(key: string, body: Buffer, contentType: string) {
  await ok(await r2().fetch(endpoint(key), { method: "PUT", body: new Uint8Array(body), headers: { "content-type": contentType, "cache-control": FOREVER } }), `upload of ${key}`);
  return key;
}

export async function getObject(key: string) {
  return Buffer.from(await (await ok(await r2().fetch(endpoint(key)), `download of ${key}`)).arrayBuffer());
}

export async function headObject(key: string) {
  const res = await r2().fetch(endpoint(key), { method: "HEAD" });
  if (res.status === 404) return null;
  await ok(res, `check of ${key}`);
  return { size: Number(res.headers.get("content-length")), type: res.headers.get("content-type") ?? "" };
}

/** Removes files whether they live in R2 or, from before the move, in Vercel Blob. Deleting is free in both. */
export async function deleteObjects(values: string[]) {
  const blobs = values.filter((v) => keyOf(v) === null);
  const keys = values.map(keyOf).filter((k): k is string => k !== null);
  await Promise.all([
    blobs.length ? delBlob(blobs) : null,
    ...keys.map(async (k) => {
      const res = await r2().fetch(endpoint(k), { method: "DELETE" });
      if (res.status !== 404) await ok(res, `delete of ${k}`);
    }),
  ]);
}

/** A URL the browser can PUT one file to, for ten minutes. The bucket's CORS policy must allow the page's origin. */
export async function uploadUrl(key: string, contentType: string) {
  const url = new URL(endpoint(key));
  url.searchParams.set("X-Amz-Expires", "600");
  const signed = await r2().sign(url.toString(), { method: "PUT", headers: { "content-type": contentType }, aws: { signQuery: true } });
  return signed.url;
}

export type Listed = { key: string; size: number; modified: string };

export async function listObjects(prefix = "") {
  const out: Listed[] = [];
  let token: string | undefined;
  do {
    const url = new URL(endpoint());
    url.searchParams.set("list-type", "2");
    if (prefix) url.searchParams.set("prefix", prefix);
    if (token) url.searchParams.set("continuation-token", token);
    const xml = await (await ok(await r2().fetch(url.toString()), "list")).text();
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const field = (name: string) => m[1].match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? "";
      out.push({ key: field("Key").replace(/&amp;/g, "&"), size: Number(field("Size")), modified: field("LastModified") });
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? xml.match(/<NextContinuationToken>([^<]+)/)?.[1] : undefined;
  } while (token);
  return out;
}
