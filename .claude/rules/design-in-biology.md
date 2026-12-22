---
paths:
  - "pages/design-in-biology/**"
  - "lib/designs/**"
  - "ui/site/WallWindow/**"
  - "pages/api/designs/**"
  - "pages/api/mcp/designs/**"
  - "scripts/designs/**"
---

# Design in Biology (`pages/design-in-biology/`)

An unlisted, endless wall of modern design in biology: covers, diagrams,
renderings, posters. **Its data is not in the repo.** Rows live in a
`designs` table beside `books`. Originals and resized WebPs are in a Cloudflare
R2 bucket served at `IMAGES_URL` (`lib/designs/storage.ts`; setup in
`docs/design-wall/notes/cloudflare.md`, kept out of git). The library's covers stay
in Vercel Blob.

One optional catch-all page serves the wall and every
`/design-in-biology/<slug>`, so opening a piece is a shallow route change and
the canvas never remounts. Don't split it into two routes. Its top-level
segments `inbox`, `artists` and `about` are pages (`RESERVED` in
`lib/designs/design.ts`), so no piece takes those slugs.

## Stages and cataloguing

A piece moves through stages, the tabs of `/design-in-biology/inbox`:

- **Finds** are research results in their own `design_finds` table, links and
  thumbnails only. Nothing is downloaded or looked up until Nehal picks one.
  Cleared finds keep their row, so the same image is never offered twice.
- **Inbox** holds what is wanted: picks and uploads waiting for their details, and
  filled-in pieces waiting for approval.
- **Decide later** holds pieces set aside from the inbox (status `later`). Leave them
  there.
- **Wall** is public.

The MCP connector at `/api/mcp/designs/<LIBRARY_MCP_SECRET>` lets Claude catalogue them;
its `INSTRUCTIONS` hold the cataloguing rules. The inbox asks for the same
secret and sends it as a header, never in a URL.

## The wall

- `lib/designs/layout.ts` is pure. Each column loops at its own height, so there is no
  seam. `lib/designs/spread.ts` deals each maker's pieces evenly through the order
  and the layout avoids stacking lookalikes; a plain shuffle clumps. The order is
  fixed by the pieces and is the same on every visit. Search results and a small
  collection use a finite grid instead.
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

## Data and loading

- **The database stores bucket keys, never URLs.** Rows are turned into URLs as
  they are read, so the images domain is the one setting `IMAGES_URL`, and the
  details cache's version hash changes with it.
- Tiles load the WebPs directly, not through `next/image`: zoom changes the
  width wanted, and each new width would be a billed transformation.
- **The page ships only `Piece`s**, what it takes to draw and place a tile. Add a
  field to `Piece` only if the wall itself needs it at once. The rest is fetched
  when it is needed, each cached for good under the wall's version: `facts`
  (makers, publication, format, colours) once the wall is up, `words` when
  someone searches, and a piece's full record from `details?slug=` when its card
  opens or a mouse rests on it. A new field a card shows goes in the record; one
  a filter or an artist's page needs goes in `Facts`.
- **Piece and single-artist pages don't carry the `Piece`s**; they fetch
  `/api/designs/pieces`. Anything about the whole wall in their props would
  rewrite every one of them in ISR at each edit.
- **Every write to `designs` sets `updated_at`.** The wall's pages read the
  table through `lib/designs/wall.ts`, which re-reads it only when the count of
  wall pieces or their latest `updated_at` moves, and names the version from
  that. A write that skips it is never seen until a new deployment. Neon bills
  every byte it sends, so pages read only the light columns.
- Search is in the browser (`lib/designs/search.ts`), so a piece's `description`
  is what makes it findable by look.
- Tiles at rest load files for at most twice the screen's pixels
  (`restingSharpness`), on the wall and in the homepage's window alike. The open
  piece gets the screen's full sharpness.

## A piece's fields

Research and adding run through `npm run designs -- <command>`
(`scripts/designs/README.md`): read an article's images at full size, pull
stills from a video, add a batch to the inbox, check usage, back up to this Mac.

A piece's `sourceText` is the source page's own words and is always shown with
its credit. `description` is ours and says what the piece looks like: search and
screen readers use it, and the card never prints it.

`Card.tsx` prints a piece's words for both the wall's card and the inbox, so what
gets approved is what goes up. Make changes to the words there.

## Artists

**Artists are derived from the pieces.** `lib/designs/artists.ts` groups the wall's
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

## Animation

An animated piece keeps its original (`motion_url`, untouched) and a small
H.264 copy (`video_url`) made with ffmpeg, which can't run on Vercel. The
connector's `add_from_url` stores only a still, so add an animated piece with
`npm run designs -- add` and its `motion` field; `-- videos` makes any missing
copy. A tile plays the copy once, the first time it is in view on a visit; the
open tile plays it once over the still, with one button for pause, play and
replay; it never loops.

## Series, competitions and details

A competition's entries go in `competition` and `award`, not `series`: a series
is stacked into a few tiles. A series made only of covers isn't stacked: each has
its own tile, in issue order in the card. Picking another from the card swaps the
two covers' places, so it opens where the reader is and none is on the wall
twice. `details` holds label and value pairs for facts only
some pieces have (Technique, Medium); don't add a column for one of those.
`latin` lists the species and genus names in a piece's words, and `Latin.tsx` sets
them in italics. The words stay plain text: titles also become URLs and alt text.
