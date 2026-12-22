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

**Don't "modernise" the `browserslist` query in `package.json`.** It keeps the
navbar's frosted glass working on Safari below 18, and breaking it gives no
warning. Why: `.claude/rules/browser-support.md`.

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
`notes/`, `campaigns/`); there are no per-kind landing pages, the
homepage indexes everything.

A piece's `meta.ts` calls `definePiece()` and is its single source of identity —
`lib/content.ts` imports it rather than restating the title, and `url` and
`ogImage` are *derived* from `href` and `art`, never typed. The MDX re-exports
it as `metadata` and default-exports
`({children}) => <MdxLayout metadata={metadata}>{children}</MdxLayout>`.
`MdxLayout` is `SeoHead` + `PageShell` (Navbar/`<main>`/Footer) +
`ArticleContainer`; most hand-built pages pass a `metadata` object through it too.
The homepage, the 404 and the library use `SeoHead` + `PageShell` directly;
campaigns use `CampaignLayout`, and the design wall `SeoHead` alone, with no site
chrome.

```bash
npm run new:piece block my-slug    # scaffold prose, meta and figures
```

`mdx-components.tsx` themes markdown, with an offset heading map (see the design
system). Author prose in markdown; reach for JSX only for props the mapping
can't express.

Don't create an `app/` directory: it makes Next force `strictNullChecks` into
`tsconfig.json`, and this repo doesn't type-check under it.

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

## Area rules (`.claude/rules/`)

Each file's `paths` list says which files it covers. Claude Code loads a rule
when it reads a matching file, so **when planning, or creating files in an area
you haven't opened yet, read its rule first.**

| Rule | Covers |
| --- | --- |
| `design-system.md` | All UI, figure and styling work: colour, type, controls, motion, covers |
| `hemoglobin.md` | The hemoglobin essay: Mol\* engine, lazy 3D, PDBs |
| `campaigns.md` | Map stories: engine, staging, bakes |
| `design-in-biology.md` | The design wall: page, data, inbox, artists |
| `nehals-library.md` | The library: page, data, adding books |
| `data-and-connectors.md` | Neon, Vercel region, MCP routes, local credentials |
| `social-cards.md` | Motifs and their 1200×630 cards |
| `article-export.md` | Essay to Substack export |
| `browser-support.md` | Why the browserslist query is pinned |

Put an instruction here only if most sessions need it. One that belongs to an
area goes in that area's rule, and a long reference goes in `docs/` with a
pointer from the rule. Don't use `@` imports to shorten this file: they load at
launch all the same. When a review settles a design question, update
`design-system.md` in the same PR.

## Comments

Comments drift; the code doesn't. One that restates a value, a decision, or a
cross-file relationship goes stale the moment either side moves, and the next
reader takes it as truth. **The default is no comment.** The *why* lives in this
file, `.claude/rules/` and `docs/` — don't re-narrate it inline.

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
