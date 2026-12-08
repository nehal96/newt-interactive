// Render the campaign sprite sheets from the three.js models in baker.js.
//
//   node scripts/campaigns/sprites/bake.mjs                  # every sheet
//   node scripts/campaigns/sprites/bake.mjs camel,boat       # just these
//   node scripts/campaigns/sprites/bake.mjs --out public/campaigns/plassey/sprites
//
// Each sheet is trimmed and packed into pages under 2x/ and, at half size, 1x/.

import { createServer } from "node:http";
import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome, Page } from "../../article-export/capture.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? fallback : process.argv[i + 1];
};
const OUT = resolve(ROOT, arg("--out", "public/campaigns/plassey/sprites"));
const only = process.argv.slice(2).find((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--out");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  try {
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(8765, "127.0.0.1", r));

const chrome = await launchChrome({ port: 9224 });
try {
  const page = await Page.open(chrome.port, "http://127.0.0.1:8765/scripts/campaigns/sprites/baker.html");
  for (let i = 0; i < 150 && !(await page.eval("window.ready === true")); i++) await new Promise((r) => setTimeout(r, 200));
  const all = await page.eval("window.SPEC_IDS");
  const ids = only ? all.filter((id) => only.split(",").includes(id)) : all;
  let meta = {};
  try {
    meta = JSON.parse(await readFile(join(OUT, "sprites.json"), "utf8"));
  } catch {}
  for (const res of ["2x", "1x"]) await mkdir(join(OUT, res), { recursive: true });
  const t0 = Date.now();
  for (const id of ids) {
    const sheet = await page.eval(`window.bakeOne(${JSON.stringify(id)})`);
    for (const [res, pages] of Object.entries(sheet.images)) {
      for (const f of await readdir(join(OUT, res))) if (f.startsWith(`${id}-`)) await rm(join(OUT, res, f));
      for (const [p, url] of pages.entries()) await writeFile(join(OUT, res, `${id}-${p}.webp`), Buffer.from(url.split(",", 2)[1], "base64"));
    }
    meta[id] = sheet.meta;
    console.log(`  ${id}: ${sheet.meta.pages} page(s)`);
  }
  await writeFile(join(OUT, "sprites.json"), JSON.stringify(meta));
  console.log(`baked ${ids.length} sheet(s) in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${OUT}`);
  page.close();
} finally {
  chrome.proc.kill();
  server.close();
}
