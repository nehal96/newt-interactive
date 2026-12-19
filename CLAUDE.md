# CLAUDE.md

Newt Interactive (newtinteractive.com) — a Next.js site of interactive science
essays. Prose is MDX; figures are React components (SVG charts,
react-three-fiber / Mol\* 3D, flow diagrams) rendered inline with the text.

## Commands

```bash
npm run dev      # localhost:3000 (Turbopack)
npm run build    # production build (webpack — see below)
npm run start    # serve the production build
npm run check    # tsc + layer lint + content invariants
```

No tests. `check` is the feedback loop: it type-checks, enforces the import
layering, and asserts the content invariants that otherwise fail silently.
`tsconfig.json` still sets `strict: false`.

### The bundler split

Dev runs Turbopack, `build` runs webpack (`next build --webpack`), and each
breaks what the other doesn't. **Suspect this first when something works in one
and not the other.**

- Turbopack's **prod** build silently breaks `next/dynamic({ ssr: false })`: the
  lazy 3D figures never mount, so the build is clean and the 3D panes are empty.
  Don't drop `--webpack` without checking they load. Retested on 16.2.12 and
  both `ssr:false` users mounted (hemoglobin: 3 canvases + Mol\* chrome;
  `/blocks/dna`: 1 canvas), so this may be fixed — verify before switching.
- Turbopack drops external `@import url()` in CSS — hence `next/font` in
  `lib/fonts.ts` rather than a stylesheet import.

### The browserslist floor

`package.json` pins `safari >= 15.4` / `ios_saf >= 15.4`. **Don't "modernise"
that query to `last N versions` or `defaults` alone** — Safari ships 26.x now,
so those resolve to Safari 26 only, and autoprefixer stops emitting
`-webkit-backdrop-filter`. Safari didn't take that property unprefixed until
18.0, so the navbar's frosted glass degrades to a flat translucent pane on every
Safari and iOS below 18, with a clean build and no warning.

Hand-writing the prefix doesn't rescue it: autoprefixer owns `backdrop-filter`
and `remove: true` is its default, so it deletes any prefixed declaration its
targets say is unnecessary. The targets are the only lever.

## Architecture

Pages Router. **A piece is a folder; everything else is a layer beneath it, and
imports point one way only.**

```
pages/<kind>/<slug>/   a piece: index.page.mdx + meta.ts + figures/
      ↓
viz/                   figure-building capability: flow, slides, chart
      ↓
ui/                    primitives + chrome: controls, prose, layout, article, site
      ↓
lib/                   pure TypeScript. No React.
```

Reached through the aliases `@ui/*`, `@viz/*`, `@lib/*`, `@hooks/*`. Nothing
below reaches up; `npm run check` fails the build if it does.

**Only `*.page.mdx` / `*.page.tsx` is a route** (`pageExtensions` in
`next.config.js`; `*.dev.tsx` routes exist under `next dev` only, like `/kit`,
which shows the shared controls) — that's what lets a piece keep its figures in
its own folder.
`_app`, `_document`, `404` and `pages/api/*` carry the suffix too or Next stops
seeing them. Pieces are grouped by kind (`essays/`, `series/`, `blocks/`,
`notes/`); there are no per-kind landing pages, the homepage indexes everything.

A piece's `meta.ts` calls `definePiece()` and is its single source of identity —
`lib/content.ts` imports it rather than restating the title, and `url` and
`ogImage` are *derived* from `href` and `art`, never typed. The MDX re-exports
it as `metadata` and default-exports
`({children}) => <MdxLayout metadata={metadata}>{children}</MdxLayout>`.
`MdxLayout` is `SeoHead` + `PageShell` (Navbar/`<main>`/Footer) +
`ArticleContainer`; hand-built pages pass a `metadata` object through it too,
and the homepage is the one exception, skipping `ArticleContainer`.

```bash
npm run check                      # tsc + layer lint + content invariants
npm run new:piece block my-slug    # scaffold prose, meta and figures
```

`mdx-components.tsx` themes markdown with an **offset heading map: `###` → `H2`,
`####` → `H3`.** Author prose in markdown; reach for JSX only for props the
mapping can't express.

## Rules

- **Import shared UI from a layer barrel** (`@ui/controls`, `@ui/prose`), not
  deep paths. `cn()` is in `lib/utils.ts`.
- **Nothing heavy goes in a barrel.** `Code`, `MathFormula` and `Homepage` are
  deliberately absent from theirs and deep-imported, because they pull prismjs,
  katex and the catalogue. A barrel's modules all ship to whoever imports it:
  `InlineCode` sits in `@ui/prose` so importing it doesn't drag `Code` along. `_app` deep-imports *only* —
  whatever it reaches ships on every route, which is how three.js once cost
  every page 425 kB.
- **A piece's `figures/index.ts` is its public surface**, and it is private to
  that piece. Prose imports figures only from there; another piece never reaches
  into it.
- **A new published piece needs a row in `lib/content.ts`** — the homepage
  catalogue. `sitemap.xml` and `feed.xml` are built from the same rows, so a
  piece with no row is a piece search engines and feed readers never see. Import
  its `meta.ts`; don't retype the title.
- **Never set a page background.** `bg-paper` is on `<body>` in
  `styles/globals.css`.
- **Figures sit on the paper** — no white fill, no frame. The Mol\* canvas
  clears to `PAPER` in `palette.ts`, which must equal Tailwind's `paper`. White
  stays for the T↔R tab thumb and the `PartsManifest` frame.
- **`ink`, not Tailwind `slate`,** for anything framing a page. `slate` stays in
  the UI *inside* figures (Slider, Tabs, Dialog, Sheet, Popover, tooltips, Flow
  nodes), which sits against a figure's palette rather than paper.
- **Three type registers:** `font-title` titles, `font-ui`
  standfirst/subtitles/dates, `font-mono` labels and code; prose is `font-body`.
  A new face means a `next/font` loader in `lib/fonts.ts` plus a key in
  `tailwind.config.js` — a family named directly in Tailwind won't resolve,
  since next/font hashes family names, and the classes go on `<html>` in
  `_document.page.tsx` so Radix portals into `<body>` stay in scope.
- **One `<h1>` per page**, in document order. Index rows are `<h2>`.
- **Dynamic class names need the Tailwind `safelist`.** Content globs cover
  `pages/`, `ui/`, `viz/` — not `lib/`, so a colour decided there travels as a
  CSS variable (`--accent`), never a class.
- **Never hardcode a hemoglobin figure colour** — `palette.ts` is the source of
  truth.

## Comments

Comments drift; the code doesn't. One that restates a value, a decision, or a
cross-file relationship goes stale the moment either side moves, and the next
reader takes it as truth. **The default is no comment.** The *why* lives in this
file and in `docs/hemoglobin/molstar.md` — don't re-narrate it inline.

Before writing one, ask: *is this a non-obvious invariant at this line that I
can't recover by reading the code?* If not, don't. Never write:

- **Value restatement** — a width, count, threshold, or class string the code
  already holds (`45rem`, `320×180`, `bg-ink-100/60`). When the code changes,
  the prose lies. This is the drift the rule exists for.
- **Decision re-narration** — the reasoning behind a palette entry, a layout
  choice, a lazy boundary. Plus plan pointers ("per the plan") and "for now /
  until we…" notes.
- **Call-site enumeration** — "used by the anatomy beats", "shared by both
  players". Find-references owns this and the list rots.
- **"mirrors X" / "matches Y" pointers.** If two files genuinely must stay in
  sync, state the *consequence of drift at the line* ("must match the
  `safelist` entry or the class is purged"), not "mirrors palette.ts".
- **History** — "extracted from…", "replaces the old…", "was Victory".
- **Restatement of the adjacent code.**

Keep three things. A **non-obvious invariant**, cut to the invariant clause with
no decorative label — `// No Mol* imports — this sits outside the lazy
boundary.` **One terse purpose line** atop a non-trivial file: what it is, never
how it works or who calls it, and skipped entirely when the name already says it
(small primitives, one-liner hooks). **Functional comments**, left exactly as
they are: `eslint-disable`, `@ts-expect-error`, `prettier-ignore`, actionable
`TODO:` / `FIXME:`.

When in doubt, delete. The only thing you must never drop is a true invariant
whose loss would let someone reintroduce a bug.

## Plans (`docs/plans/`)

Multi-PR work keeps one plan file here. **Read the open one before starting
related work.** It lists only what's left: update it in the same PR as the
work, removing what shipped (one line under Done, with the PR) and what was
dropped (one line under Decisions, with why). When the work ends, mark the
status closed and keep the file as the record. Mark unchecked claims ⚠.
Private notes and to-dos don't go here — the repo is public.

## Design detail

Columns are `max-w-prose` (45rem) for essays, `max-w-column` (46rem) for the
homepage. The index meta line has **no middots** — kind, extent and date are
separated by their registers and a `gap-x-4`.

**Covers (`ui/site/CoverArt/`)** are drawn, not screenshotted: inline SVG
from three primitives (node, edge, field), so a new piece means a ~20-line motif
beside the others (`art: "<motif>"`, or `cover: "<path>"` as the escape hatch).
Its ramp is literal hex on purpose — that's the motif vocabulary — while colours
outside it take Tailwind classes to track the site's tokens (`fill-paper`,
`stroke-ink-400`). Four rules keep the set related:

- **No text inside the art** — illegible at the 160px thumb, sliced by any crop.
- **Everything inside the safe band** (x 40–280, y 30–150 of 320×180), so one
  drawing serves thumb and featured sizes.
- **Space repetitions by their edges, not their centres** — they're different
  widths, so centre spacing clumps the wide ones.
- **Exactly one red element**, on the thing worth looking at. Indigo carries
  structure.

## The hemoglobin essay (`pages/essays/hemoglobin/figures/`)

The reference pattern for interactive-heavy work: narrative sections
(`anatomy/`, `catching/`, `release/`, `cooperativity/`, `quaternary/`) over
shared infrastructure.

- `molstar-engine.ts` / `molstar-chrome.ts` / `boot-queue.ts` — the shared Mol\*
  engine; `boot-queue.ts` caps concurrent plugin boots so a fast scroll past
  several viewers doesn't jank.
- `Lazy3DFigure.tsx` — each heavy player is `next/dynamic({ ssr: false })`, boots
  near the viewport, idles off-screen. This is what the Turbopack bug breaks.
- `palette.ts` for colour, `Term.tsx` for a term's first mention in prose.
- Cooperativity's charts are hand-rolled SVG on `cooperativity/chart.tsx`, not
  Victory.
- PDBs in `public/structures/` are regenerated from `2HHB.pdb` by the Python
  scripts in `scripts/`. `anatomy/beats.ts` stays free of Mol\* imports to stay
  outside the lazy boundary.

**Read `docs/hemoglobin/molstar.md` before touching the 3D code.**

## Nehal's Library (`pages/nehals-library/`)

An unlisted page of every book on the shelves. **Its data is not in the repo.**
Rows live in a Neon Postgres `books` table (`lib/library/db.ts`), covers in a
**public** Vercel Blob store (a private store rejects public uploads, and the
access mode is fixed at creation). The page is ISR: `getStaticProps` reads the
table, and every write regenerates it through `/api/library/revalidate`.

Books are added by talking to Claude, not by editing code. The MCP connector at
`/api/mcp/<LIBRARY_MCP_SECRET>` exposes lookup, add, update, cover and search
tools; its `INSTRUCTIONS` hold the edition rules (the record describes the
owned copy, so cover and publisher must match the photo). The secret in the
path is the only auth — rotate the env var to revoke it.

The connector is a **Pages** API route that adapts Node req/res to the Web
`Request` mcp-handler expects. Don't move it to `app/`: an `app/` directory
makes Next force `strictNullChecks` into `tsconfig.json`, and this repo
doesn't type-check under it.

Locally, `vercel env pull .env.development.local` brings the database and Blob
credentials; `.env.local` is left alone.

**Functions run in `iad1` (`vercel.json`) because the Neon project is in AWS
`us-east-1`.** Every page rebuild and API call queries it, so a function region
on the other coast adds a cross-country round trip to each query. Move them
together.

## Campaigns (`viz/campaign/`, `pages/campaigns/`)

Full-screen map stories rather than articles. The engine is `viz/campaign/`
(PixiJS, loaded lazily); a campaign is a piece folder whose MDX holds one
`<Step>` per step and whose `figures/` holds the staging as data, keyed by the
same step ids. Sprites and grounds are baked offline, never computed in the
reader's browser. Plassey is unlisted (`UNLISTED` in
`scripts/check-content.mjs`) until it gets a catalogue row and a motif.
**Read `docs/campaigns/README.md` before touching the engine or a bake** —
the maps run at different scales and the chapter zoom depends on that ratio.

## Design in Biology (`pages/design-in-biology/`)

An unlisted, endless wall of modern design in biology: covers, diagrams,
renderings, posters. **Its data is not in the repo either.** Rows live in a
`designs` table beside `books`. Originals and resized WebPs are in a Cloudflare
R2 bucket served at `IMAGES_URL` (`lib/designs/storage.ts`; setup in
`docs/design-wall/notes/cloudflare.md`, kept out of git). The library's covers stay in Vercel Blob.
One optional catch-all page serves the wall and every
`/design-in-biology/<slug>`, so opening a piece is a shallow route change and
the canvas never remounts. Don't split it into two routes. Its top-level
segments `inbox`, `artists` and `about` are pages (`RESERVED` in
`lib/designs/design.ts`), so no piece takes those slugs.

A piece moves through stages, the tabs of `/design-in-biology/inbox`.
**Finds** are research results in their own `design_finds` table, links and
thumbnails only. Nothing is downloaded or looked up until Nehal picks one.
**Inbox** holds what is wanted: picks and uploads waiting for their details, and
filled-in pieces waiting for approval. **Decide later** holds pieces set aside
from the inbox (status `later`): leave them there. **Wall** is public. Cleared finds keep
their row, so the same image is never offered twice. The MCP
connector at `/api/mcp/designs/<LIBRARY_MCP_SECRET>` lets Claude catalogue them;
its `INSTRUCTIONS` hold the cataloguing rules. The inbox asks for the same
secret and sends it as a header, never in a URL.

- `lib/designs/layout.ts` is pure. Each column loops at its own height, so there is no
  seam. `lib/designs/spread.ts` deals each maker's pieces evenly through the order
  and the layout avoids stacking lookalikes; a plain shuffle clumps. The order is
  fixed by the pieces, not random per visit. Search results and a small collection use a finite grid instead.
- **The homepage's window opens into the wall with nothing moving.**
  `lib/designs/window.ts` cuts its tiles from the wall's own first layout, and
  `lib/designs/handoff.ts` passes the wall its starting camera and the images
  already decoded. Anything that changes the wall's first view (order, stacks,
  `METRICS`, the home camera) changes both, or the swap jumps.
- **One microscope lens serves both pages** (`ui/site/WallWindow/Microscope.tsx`): the
  homepage window and the wall's button. It draws its own magnified copies of
  the tiles under it from whatever it floats over (`tilesIn`, and the wall's
  camera each frame), so it never touches the wall's tiles.
- `wall/Wall.tsx` moves the layer by writing its transform directly. React
  re-renders only when the view leaves the mounted rectangle, so keep camera
  state out of `useState`.
- **A piece's image is never on screen twice.** Opening one moves the camera in
  on its tile and the floating card holds only words; closing moves the camera
  back. The page has no site nav: title, search and card float over the wall.
- Filtered results ripple up in place. Don't send tiles travelling between the
  wall and the results: where a tile sat on the wall is arbitrary, so the
  direction reads as noise. Typing animates only the first letter.
- **The database stores bucket keys, never URLs.** Rows are turned into URLs as
  they are read, so the images domain is the one setting `IMAGES_URL`, and the
  details cache's version hash changes with it.
- Tiles load the WebPs directly, not through `next/image`: zoom changes the
  width wanted, and each new width would be a billed transformation.
- **The page ships only `Piece`s**, what it takes to draw and place a tile. Full
  records come from `/api/designs/details?v=<version>` once the wall is up, cached
  for good under that version. Add a field to `Piece` only if the wall
  itself needs it before then.
- **Every write to `designs` sets `updated_at`.** The wall's pages read the
  table through `lib/designs/wall.ts`, which re-reads it only when the count of
  wall pieces or their latest `updated_at` moves, and names the version from
  that. A write that skips it is never seen until a new deployment. Neon bills
  every byte it sends, so pages read only the light columns.
- Search is in the browser (`lib/designs/search.ts`), so a piece's `description`
  is what makes it findable by look.

Research and adding run through `npm run designs -- <command>`
(`scripts/designs/README.md`): read an article's images at full size, pull
stills from a video, add a batch to the inbox, check usage, back up to this Mac.

A piece's `sourceText` is the source page's own words and is always shown with
its credit. `description` is ours and says what the piece looks like: search and
screen readers use it, and the card never prints it.

`Card.tsx` prints a piece's words for both the wall's card and the inbox, so what
gets approved is what goes up. Change it there, not in either one.

**Artists** are derived, not stored: `lib/designs/artists.ts` groups the wall's
pieces by maker name, and a name's slug is its page,
`/design-in-biology/artists/<slug>`. So one person spelled two ways is two
artists: keep a maker's name identical on every piece. What we add about them
(website, their own words with its source, links, Nehal's note) is in the
`artists` table (`lib/designs/artist-info.ts`), keyed by that slug, and every
field is optional. A link carries a `kind` (shop, agent, studio, work, more) unless
it is a social profile: profiles and shops become icons, the rest rows in the
card's facts. `/artists` lists them by surname (`sort_as` overrides);
`/about` is the about card. All of these are views of the same catch-all page:
the card holds a piece, an artist, the list or the about text, and an artist's
pieces sit in a grid beside their card (`aside` on the wall).

An animated piece keeps its original (`motion_url`, untouched) and a small
H.264 copy (`video_url`) made by `npm run designs -- videos` with ffmpeg, which
can't run on Vercel: a piece added through the connector gets its copy only
when that command is run. A tile plays the copy once, the first time it is in view on a visit; the open tile plays it once over the still,
with one button for pause, play and replay; it never loops.

A competition's entries go in `competition` and `award`, not `series`: a series
is stacked into a few tiles. A series made only of covers isn't stacked: each has
its own tile, in issue order in the card. Picking another from the card swaps the
two covers' places, so it opens where the reader is and none is on the wall
twice. `details` holds label and value pairs for facts only
some pieces have (Technique, Medium); don't add a column for one of those.
`latin` lists the species and genus names in a piece's words, and `Latin.tsx` sets
them in italics. The words stay plain text: titles also become URLs and alt text.

## Social cards (`scripts/og-cards.mjs`)

Every `CoverArt` motif rasterised to a 1200×630 PNG in `public/images/og/`, which
is what the pieces point `ogImage` at. Needs the dev server up; it shoots
`/og-card`, a capture surface that 404s outside development.

```bash
node scripts/og-cards.mjs        # → public/images/og/<motif>.png
```

A new motif means adding it to `lib/motifs.ts` — the `Motif` type and the
capture surface both read that list, and the script rasterises whatever the
surface renders — and re-running this. `npm run
check` fails on a motif with no PNG. Pieces using the `cover:` escape hatch have
no motif, so their card is hand-made at the same 1200×630.

## Article export (`scripts/article-export/`)

A live essay → Substack-ready markdown + figure screenshots, into
`docs/<slug>/export/`. Needs the dev server up.

```bash
node scripts/article-export/cli.mjs all hemoglobin      # extract → shoot → link captions
node scripts/article-export/cli.mjs record hemoglobin   # animated figures as GIFs (needs ffmpeg)
```

It relies on every figure rendering as a `<figure>` in document order, so prose
placeholders and screenshots line up 1:1. `rules.mjs` encodes the project's
component vocabulary — update it there when shared essay components change. The
remaining commands and the headless-WebGL gotcha are in that folder's
`README.md`.
