// The design wall's image bucket: Cloudflare R2, reached through its S3 API. Server-only.
import { AwsClient } from "aws4fetch";

function need(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set: add it to .env.development.local and to Vercel.`);
  return v;
}

const imagesUrl = () => need("IMAGES_URL").replace(/\/+$/, "");

/** The database stores bucket keys ("designs/ab12-480.webp"); visitors load them from IMAGES_URL. */
export const publicUrl = (key: string) => `${imagesUrl()}/${key}`;

/** The key behind a stored key or a public URL. */
export function keyOf(value: string) {
  const base = imagesUrl();
  return value.startsWith(`${base}/`) ? value.slice(base.length + 1) : value;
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

export async function deleteObjects(values: string[]) {
  await Promise.all(
    values.map(keyOf).map(async (k) => {
      const res = await r2().fetch(endpoint(k), { method: "DELETE" });
      if (res.status !== 404) await ok(res, `delete of ${k}`);
    }),
  );
}

/** A URL the browser can PUT one file to, for ten minutes. The bucket's CORS policy must allow the page's origin. */
export async function uploadUrl(key: string, contentType: string) {
  const url = new URL(endpoint(key));
  url.searchParams.set("X-Amz-Expires", "600");
  const signed = await r2().sign(url.toString(), { method: "PUT", headers: { "content-type": contentType }, aws: { signQuery: true } });
  return signed.url;
}

type Listed = { key: string; size: number; modified: string };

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
