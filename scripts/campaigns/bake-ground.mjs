// Bake a campaign's painted ground and scenery placements.
//
//   npm run dev                                    # the page this reads is /campaigns/<slug>/ground
//   node scripts/campaigns/bake-ground.mjs plassey # → public/campaigns/plassey/<map>/ground.{webp,json}

import { mkdir, writeFile } from "node:fs/promises";
import { launchChrome, Page } from "../article-export/capture.mjs";

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? fallback : process.argv[i + 1];
};
const slug = process.argv[2];
if (!slug || slug.startsWith("--")) {
  console.error("usage: node scripts/campaigns/bake-ground.mjs <slug> [--origin http://localhost:3000]");
  process.exit(1);
}
const origin = arg("--origin", "http://localhost:3000");

const chrome = await launchChrome({ port: 9225 });
let page;
try {
  page = await Page.open(chrome.port, `${origin}/campaigns/${slug}/ground`);
  let state = "";
  for (let i = 0; i < 600 && !/^(done|failed)/.test(state); i++) {
    await new Promise((r) => setTimeout(r, 500));
    const next = await page.eval(`document.querySelector("[data-state]")?.dataset.state ?? ""`);
    if (next !== state) console.log(`  ${next}`);
    state = next;
  }
  if (state !== "done") throw new Error(`the bake page ended in "${state}"`);
  const grounds = await page.eval("window.__ground");
  for (const [map, { webp, json }] of Object.entries(grounds)) {
    const dir = new URL(`../../public/campaigns/${slug}/${map}/`, import.meta.url);
    await mkdir(dir, { recursive: true });
    const bytes = Buffer.from(webp.split(",", 2)[1], "base64");
    await writeFile(new URL("ground.webp", dir), bytes);
    await writeFile(new URL("ground.json", dir), JSON.stringify(json));
    console.log(`${map}: ${(bytes.length / 1e6).toFixed(2)} MB ground, ${json.scenery.length / 4} scenery, ${json.water.length} water points`);
  }
} finally {
  page?.close();
  chrome.proc.kill();
}
