// npm run designs -- <command>: research, add, back up and check the Design in Biology wall. See README.md here.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { ROOT, lib } from "./load.mjs";

const sharp = createRequire(`${ROOT}/`)("sharp");
const { neon } = createRequire(`${ROOT}/`)("@neondatabase/serverless");
const UA = { "User-Agent": "image-catalogue-research/1.0" };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;
const sql = () => neon(process.env.DATABASE_URL);
const SCRATCH = path.join(ROOT, "tmp", "designs");
const BACKUP = path.join(os.homedir(), "Documents", "Newt", "Design wall backup");
const FREE_BYTES = 10e9;

const text = (html) =>
  html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#8217;|&#39;|&rsquo;/g, "’")
    .replace(/&#8220;|&ldquo;/g, "“")
    .replace(/&#8221;|&rdquo;/g, "”")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;|&#038;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** WordPress and most CMSs serve resized copies; these are the names the full-size file usually goes by. */
const fuller = (u) => {
  const out = [u];
  const bare = u.replace(/-\d+x\d+(?=\.\w+$)/, "").replace(/-e\d{10,}(?=\.\w+$)/, "");
  if (bare !== u) out.unshift(bare);
  const unscaled = bare.replace(/-scaled(?=\.\w+$)/, "");
  if (unscaled !== bare) out.unshift(unscaled);
  return [...new Set(out)];
};

async function fetchImage(u) {
  const res = await fetch(u, { headers: { ...UA, Accept: "image/avif,image/webp,image/png,image/jpeg,*/*" } }).catch(() => null);
  if (!res?.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  try {
    const m = await sharp(buf).metadata();
    return { buf, ...m };
  } catch {
    return null;
  }
}

async function sheet(items, file) {
  const tiles = [];
  for (const [n, it] of items.entries()) {
    const label = Buffer.from(`<svg width="590" height="24"><text x="3" y="17" font-size="15" font-family="Helvetica">${it.label}</text></svg>`);
    const img = await sharp(it.buf, { pages: 1 }).flatten({ background: "#fff" }).resize(590, 420, { fit: "contain", background: "#ddd" }).png().toBuffer();
    tiles.push({ input: label, left: (n % 3) * 600, top: Math.floor(n / 3) * 450 }, { input: img, left: (n % 3) * 600, top: Math.floor(n / 3) * 450 + 24 });
  }
  if (!tiles.length) return;
  await sharp({ create: { width: 1800, height: Math.ceil(items.length / 3) * 450, channels: 3, background: "#fff" } }).composite(tiles).jpeg({ quality: 86 }).toFile(file);
}

// Small enough to stream on a phone: H.264 at most 1280 wide, no sound, metadata first so it starts before it has all loaded.
const VIDEO_WIDTH = 1280;

/** Makes the copy of an animation the wall plays, stores it, and returns its key. Needs ffmpeg. */
async function makeVideo(id, motion) {
  const crypto = await import("node:crypto");
  const { putObject } = await lib("storage");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "design-video-"));
  const [from, to] = [path.join(dir, "in"), path.join(dir, "out.mp4")];
  fs.writeFileSync(from, motion);
  execFileSync("ffmpeg", [
    "-v", "error", "-i", from,
    "-vf", `scale='trunc(min(${VIDEO_WIDTH},iw)/2)*2':-2:flags=lanczos,format=yuv420p`,
    "-c:v", "libx264", "-crf", "24", "-preset", "slow", "-movflags", "+faststart", "-an", to,
  ]);
  const buf = fs.readFileSync(to);
  fs.rmSync(dir, { recursive: true });
  const hash = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 8);
  return { key: await putObject(`designs/video/${id}-${hash}.mp4`, buf, "video/mp4"), bytes: buf.length };
}

const COMMANDS = {
  /** An article's text, credits and every image in page order, at the largest size the site has, plus a contact sheet. */
  async read(url, dir) {
    if (!url) throw new Error("Usage: read <article url> [folder]");
    dir ??= path.join(SCRATCH, new URL(url).pathname.split("/").filter(Boolean).pop() ?? "page");
    fs.mkdirSync(dir, { recursive: true });
    const html = await (await fetch(url, { headers: UA })).text();
    fs.writeFileSync(path.join(dir, "page.html"), html);
    const body = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
    const all = text(html);
    console.log("TITLE  ", html.match(/<title>([^<]*)/)?.[1]);
    console.log("STAND  ", html.match(/(?:og:)?description" content="([^"]*)/)?.[1]);
    console.log("\n" + all.slice(0, 1200));
    for (const m of all.matchAll(/(Illustrat\w*|Photo\w*|Artistry|Artwork|Image|Courtesy|Credit|Animation|originally (?:published|appeared))( by|:| of| courtesy| from| in)[^.]{0,160}/gi)) {
      console.log("CREDIT …" + all.slice(Math.max(0, m.index - 40), m.index + 200));
    }
    for (const m of html.matchAll(/"sameAs":\[([^\]]*)\]/g)) console.log("LINKS  ", m[1].replace(/"/g, ""));

    const found = [];
    const seen = new Set();
    const add = (u, note) => {
      try {
        u = new URL(u.replace(/&amp;/g, "&"), url).href;
      } catch {
        return;
      }
      if (/\.svg(\?|$)|data:|gravatar|-\d{2,3}x\d{2,3}\.\w+$/.test(u) && !/-\d{3,}x\d{3,}\./.test(u)) return;
      if (seen.has(u)) return;
      seen.add(u);
      found.push({ u, note, at: found.length });
    };
    for (const m of body.matchAll(/<img[^>]*>/g)) {
      const tag = m[0];
      const set = (tag.match(/(?:data-)?srcset="([^"]+)"/)?.[1] ?? "").split(",").map((s) => s.trim().split(/\s+/)).filter((s) => s[0]);
      const biggest = set.sort((a, b) => parseInt(b[1]) - parseInt(a[1]))[0]?.[0];
      const src = biggest ?? tag.match(/data-src="([^"]+)"/)?.[1] ?? tag.match(/ src="([^"]+)"/)?.[1];
      if (src) add(src, `alt: ${tag.match(/alt="([^"]*)"/)?.[1] ?? ""}`);
    }
    for (const m of body.matchAll(/url\(['"]?(https?:[^'")]+)/g)) add(m[1], "(background)");
    for (const m of body.matchAll(/<(?:video|source)[^>]*?(?:src|poster)="([^"]+)"/g)) add(m[1], "(video)");
    const og = html.match(/og:image" content="([^"]+)/)?.[1];
    if (og) add(og, "(share image)");

    const saved = [];
    for (const f of found) {
      if (/\.(mp4|webm|mov)(\?|$)/i.test(f.u)) {
        console.log(`video  ${f.u}  → npm run designs -- frames <file or url>`);
        continue;
      }
      let best;
      for (const cand of fuller(f.u)) {
        const got = await fetchImage(cand);
        if (got && (!best || got.width > best.width)) best = { ...got, u: cand };
        await pause(150);
      }
      if (!best || Math.max(best.width, best.height) < 300) continue;
      const n = String(saved.length).padStart(2, "0");
      const file = path.join(dir, `${n}.${best.format === "jpeg" ? "jpg" : best.format}`);
      fs.writeFileSync(file, best.buf);
      const where = body.indexOf(f.u.split("/").pop().replace(/\.\w+$/, "").slice(0, 20));
      const figure = where >= 0 ? body.slice(where, where + 3000).match(/<figcaption[\s\S]*?<\/figcaption>/)?.[0] : undefined;
      console.log(`\n${n}  ${best.width}×${best.height}  ${mb(best.buf.length)}  ${best.u}${best.u !== f.u ? "  (full size of the page's copy)" : ""}`);
      console.log(`    ${f.note}${figure ? `\n    caption: ${text(figure)}` : ""}`);
      saved.push({ buf: best.buf, label: `${n}  ${best.width}×${best.height}` });
    }
    await sheet(saved, path.join(dir, "sheet.jpg"));
    console.log(`\n${saved.length} images in ${dir} (contact sheet: sheet.jpg). Page order runs top to bottom; the last few are often the site's "keep reading" links.`);
  },

  /** Stills spread through a video, for pieces that only exist as animations. */
  async frames(video, count = "12", dir) {
    if (!video) throw new Error("Usage: frames <video file or url> [count] [folder]");
    dir ??= path.join(SCRATCH, "frames", path.basename(video).replace(/\.\w+$/, ""));
    fs.mkdirSync(dir, { recursive: true });
    let file = video;
    if (/^https?:/.test(video)) {
      file = path.join(dir, "video" + (path.extname(new URL(video).pathname) || ".mp4"));
      fs.writeFileSync(file, Buffer.from(await (await fetch(video, { headers: UA })).arrayBuffer()));
    }
    const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());
    const items = [];
    for (let k = 0; k < Number(count); k++) {
      const t = (seconds * (0.02 + (0.96 * k) / Number(count))).toFixed(2);
      const out = path.join(dir, `${String(k).padStart(2, "0")}.png`);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", t, "-i", file, "-frames:v", "1", out]);
      const m = await sharp(out).metadata();
      items.push({ buf: fs.readFileSync(out), label: `${String(k).padStart(2, "0")}  ${t}s  ${m.width}×${m.height}` });
    }
    await sheet(items, path.join(dir, "sheet.jpg"));
    console.log(`${items.length} stills from ${seconds.toFixed(1)}s in ${dir}`);
  },

  /**
   * Adds pieces from a JSON file: an array of { file or url, motion, ...fields }. Fields follow lib/designs/schema.ts. A title
   * already in the inbox or on the wall is skipped. --dry checks the file without storing anything.
   */
  async add(batch, flag) {
    if (!batch) throw new Error("Usage: add <batch.json> [--dry]");
    const { FIELDS } = await lib("schema");
    const db = await lib("db");
    const { storeImage, storeMotion, download, newId, readStored } = await lib("images");
    const items = JSON.parse(fs.readFileSync(batch, "utf8"));
    const have = new Set([...(await db.inboxDesigns()), ...(await db.laterDesigns()), ...(await db.wallDesigns())].map((r) => r.title));
    for (const { file, url, motion, ...fields } of items) {
      const parsed = FIELDS.parse({ tags: [], ...fields });
      const from = file ? path.resolve(path.dirname(batch), file) : url;
      if (!from) throw new Error(`"${parsed.title}" has no file or url.`);
      if (have.has(parsed.title)) {
        console.log("skip, already there:", parsed.title);
        continue;
      }
      if (flag === "--dry") {
        console.log("ok", parsed.title, file ? (fs.existsSync(from) ? "" : "(file missing)") : "");
        continue;
      }
      const buf = file ? fs.readFileSync(from) : Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer());
      const id = newId();
      const image = await storeImage(id, buf);
      if (motion) {
        const moving = /^https?:/.test(motion) ? await download(motion) : fs.readFileSync(path.resolve(path.dirname(batch), motion));
        image.motion_url = await storeMotion(id, moving);
        image.video_url = (await makeVideo(id, moving)).key;
      }
      const row = await db.insertDesign(id, image, parsed);
      await readStored(`${row.image_base}-${row.image_widths[0]}.webp`);
      console.log("added", row.title, `${row.image_width}×${row.image_height}`, row.image_widths.join("/"), row.motion_url ? "+ animation" : "");
      have.add(parsed.title);
    }
  },

  /** Makes the playable copy of every animated piece that lacks one. --again remakes them all. */
  async videos(flag) {
    const { readStored } = await lib("images");
    const rows = await sql()`select id, title, motion_url, video_url from designs where motion_url is not null`;
    for (const r of rows.filter((r) => flag === "--again" || !r.video_url)) {
      const motion = await readStored(r.motion_url);
      const { key, bytes } = await makeVideo(r.id, motion);
      await sql()`update designs set video_url = ${key}, updated_at = now() where id = ${r.id}`;
      console.log(`${mb(motion.length)} → ${mb(bytes)}  ${r.title}`);
    }
  },

  /** How full the bucket is, what's left in the free allowance, and the collection's counts. */
  async usage() {
    const { listObjects } = await lib("storage");
    const objects = await listObjects();
    const bytes = objects.reduce((s, o) => s + o.size, 0);
    const originals = objects.filter((o) => o.key.startsWith("designs/originals/")).reduce((s, o) => s + o.size, 0);
    const [{ wall, inbox, later, legacy }] = await sql()`
      select count(*) filter (where status = 'wall') as wall, count(*) filter (where status = 'inbox') as inbox,
             count(*) filter (where status = 'later') as later,
             count(*) filter (where image_base like 'http%') as legacy from designs`;
    const pieces = Number(wall) + Number(inbox) + Number(later) - Number(legacy);
    const each = pieces ? bytes / pieces : 3.7e6;
    console.log(`R2: ${objects.length} files, ${mb(bytes)} (originals ${mb(originals)}) of ${mb(FREE_BYTES)} free`);
    console.log(`Pieces: ${wall} on the wall, ${inbox} in the inbox, ${later} to decide later${Number(legacy) ? `, ${legacy} still in Vercel Blob` : ""}`);
    console.log(`About ${mb(each)} a piece: room for ~${Math.max(0, Math.floor((FREE_BYTES - bytes) / each))} more before R2 costs anything`);
    if (bytes > FREE_BYTES) console.log(`Over the free 10 GB: about $${(((bytes - FREE_BYTES) / 1e9) * 0.0185).toFixed(2)} a month`);
  },

  /** Mirrors every image to this Mac and saves the database rows beside them. Safe to run any time; it only adds. */
  async backup(dir = BACKUP) {
    const { listObjects, getObject } = await lib("storage");
    fs.mkdirSync(dir, { recursive: true });
    const objects = await listObjects();
    let fetched = 0;
    for (const o of objects) {
      const file = path.join(dir, "images", o.key);
      if (fs.existsSync(file) && fs.statSync(file).size === o.size) continue;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, await getObject(o.key));
      fetched++;
    }
    const db = sql();
    const stamp = new Date().toISOString().slice(0, 10);
    const rows = { designs: await db`select * from designs order by created_at`, finds: await db`select * from design_finds order by created_at` };
    fs.writeFileSync(path.join(dir, `database-${stamp}.json`), JSON.stringify(rows, null, 1));
    console.log(`${dir}: ${objects.length} images (${fetched} new), ${rows.designs.length} pieces and ${rows.finds.length} finds saved`);
  },

  /**
   * Moves pieces stored before R2 from Vercel Blob. Run plain to copy and verify every file, then with --switch to
   * point the database at R2, then with --clean once the wall is checked, to delete the Vercel copies.
   */
  async migrate(flag) {
    const { headObject, putObject } = await lib("storage");
    const db = sql();
    const rows = await db`select id, title, original_url, image_base, image_widths from designs`;
    const legacy = rows.filter((r) => r.image_base.startsWith("http"));
    const pathOf = (u) => decodeURIComponent(new URL(u).pathname.slice(1));
    const filesOf = (r) => [r.original_url, ...r.image_widths.map((w) => `${r.image_base}-${w}.webp`)];
    console.log(`${legacy.length} of ${rows.length} pieces still in Vercel Blob`);

    if (flag === "--clean") {
      const { del, list } = createRequire(`${ROOT}/`)("@vercel/blob");
      const referenced = new Set(legacy.flatMap(filesOf));
      const blobs = [];
      let cursor;
      do {
        const page = await list({ prefix: "designs/", cursor, limit: 1000 });
        blobs.push(...page.blobs);
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      const gone = blobs.filter((b) => !referenced.has(b.url));
      for (let i = 0; i < gone.length; i += 500) await del(gone.slice(i, i + 500).map((b) => b.url));
      console.log(`Deleted ${gone.length} Vercel copies (${mb(gone.reduce((s, b) => s + b.size, 0))}); kept ${blobs.length - gone.length} still in use`);
      return;
    }

    let copied = 0;
    let ready = 0;
    for (const r of legacy) {
      let all = true;
      for (const u of filesOf(r)) {
        const key = pathOf(u);
        if (await headObject(key)) continue;
        const res = await fetch(u);
        if (!res.ok) {
          console.log(`  missing in Vercel: ${u}`);
          all = false;
          continue;
        }
        const buf = Buffer.from(await res.arrayBuffer());
        await putObject(key, buf, res.headers.get("content-type") ?? "application/octet-stream");
        copied++;
        if ((await headObject(key))?.size !== buf.length) all = false;
      }
      if (!all) {
        console.log(`  not ready: ${r.title ?? r.id}`);
        continue;
      }
      ready++;
      if (flag === "--switch") {
        await db`update designs set original_url = ${pathOf(r.original_url)}, image_base = ${pathOf(r.image_base)} where id = ${r.id}`;
      }
    }
    console.log(`Copied ${copied} files; ${ready} of ${legacy.length} pieces verified in R2${flag === "--switch" ? " and switched" : ""}`);
  },
};

const [command, ...args] = process.argv.slice(2);
if (!COMMANDS[command]) {
  console.log(`Commands: ${Object.keys(COMMANDS).join(", ")}. See scripts/designs/README.md.`);
  process.exit(command ? 1 : 0);
}
await COMMANDS[command](...args).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
