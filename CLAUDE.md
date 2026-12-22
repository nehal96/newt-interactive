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

There are no tests, so run `npm run check` after a change. It type-checks,
enforces the import layering, and catches content mistakes that give no error
elsewhere. `tsconfig.json` still sets `strict: false`.

### The bundler split

Dev runs Turbopack and `build` runs webpack (`next build --webpack`). Each breaks
things the other doesn't. **Suspect this first when something works in one and
fails in the other.**

- **Keep `--webpack` on the build.** Under Turbopack's production build, the
  hemoglobin essay's Mol\* figures lose their molecules. Last tested on Next
  16.2.12 with Mol\* 5.11.0: the build passed and all 11 canvases mounted, but the
  three figures checked showed only their axis markers, with `TypeError`s in the
  console. Counting canvases misses this, so look at the figures before switching.
- Turbopack drops external `@import url()` in CSS. That is why fonts load through
  `next/font` in `lib/fonts.ts`.

### The browserslist floor

**Don't "modernise" the `browserslist` query in `package.json`.** It keeps the
navbar's frosted glass working on Safari below 18, and breaking it gives no
warning. Why: `.claude/rules/browser-support.md`.

## Architecture

The site uses the Pages Router. **A piece is a folder. Everything else is a layer
beneath it, and imports only point down.**

```
pages/<kind>/<slug>/   a piece: index.page.mdx + meta.ts + figures/
      ↓
viz/                   figure-building capability: flow, slides, chart
      ↓
ui/                    primitives + chrome: controls, prose, layout, article, site
      ↓
lib/                   pure TypeScript. No React.
```

Import through the aliases `@ui/*`, `@viz/*`, `@lib/*` and `@hooks/*`. `npm run
check` fails if a layer imports from one above it.

**Only `*.page.mdx` and `*.page.tsx` files are routes** (`pageExtensions` in
`next.config.js`), so a piece can keep its figures in its own folder. `_app`,
`_document`, `404` and `pages/api/*` need the suffix too, or Next ignores them.
`*.dev.tsx` routes exist only under `next dev`; `/kit`, which shows the shared
controls, is one.

Pieces are grouped by kind (`essays/`, `series/`, `blocks/`, `notes/`,
`campaigns/`). Kinds have no landing pages; the homepage indexes everything.

A piece's `meta.ts` calls `definePiece()` and is the only place its title and
other details are written. `lib/content.ts` imports it, and `url` and `ogImage`
are derived from `href` and `art`, so never type those two. The MDX re-exports it
as `metadata` and default-exports
`({children}) => <MdxLayout metadata={metadata}>{children}</MdxLayout>`.

`MdxLayout` is `SeoHead` + `PageShell` (Navbar/`<main>`/Footer) +
`ArticleContainer`. Most hand-built pages use it too. The homepage, the 404 and
the library use `SeoHead` + `PageShell` directly. Campaigns use `CampaignLayout`
and the design wall uses `SeoHead` alone, both without the site's navbar and
footer.

```bash
npm run new:piece block my-slug    # scaffold prose, meta and figures
```

Write prose in markdown, which `mdx-components.tsx` styles. Use JSX only for props
markdown can't express. Heading levels are offset; see the design system.

Don't create an `app/` directory: it makes Next force `strictNullChecks` into
`tsconfig.json`, and this repo doesn't type-check under it.

## Rules

- **Import shared UI from a layer barrel** (`@ui/controls`, `@ui/prose`), not
  deep paths. `cn()` is in `lib/utils.ts`.
- **Nothing heavy goes in a barrel**, because importing one thing from a barrel
  ships all of it. `Code`, `MathFormula` and `Homepage` pull in prismjs, katex and
  the catalogue, so they are left out and imported by deep path. `InlineCode` is
  separate from `Code` for the same reason.
- **`_app` uses deep imports only.** Whatever it reaches ships on every route;
  three.js once cost every page 425 kB this way.
- **A piece's figures are private to it.** Its prose imports them only from
  `figures/index.ts`, and no other piece imports them at all.
- **A new published piece needs a row in `lib/content.ts`.** The homepage,
  `sitemap.xml` and `feed.xml` are built from those rows, so readers and search
  engines never see a piece without one. Import its `meta.ts`; don't retype the
  title.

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

**The default is no comment.** A comment that restates a value, a decision or a
link between files goes out of date when either side changes, and the next reader
believes it. Reasons belong in this file, `.claude/rules/` and `docs/`.

Write a comment only for a non-obvious invariant that can't be recovered by
reading the code at that line. Never write:

- **A value the code already holds**, such as a width, count, threshold or class
  string (`45rem`, `320×180`, `bg-ink-100/60`).
- **The reasoning behind a decision**, such as a palette entry, a layout choice or
  a lazy boundary. This includes plan pointers ("per the plan") and "for now" or
  "until we…" notes.
- **A list of callers** ("used by the anatomy beats", "shared by both players").
  Find-references answers that.
- **"Mirrors X" or "matches Y".** If two files must stay in sync, state at the line
  what breaks when they don't: "must match the `safelist` entry or the class is
  purged".
- **History** ("extracted from…", "replaces the old…", "was Victory").
- **A restatement of the adjacent code.**

Keep three kinds:

- **A non-obvious invariant**, cut to the invariant itself with no decorative
  label: `// No Mol* imports — this sits outside the lazy boundary.`
- **One short purpose line** at the top of a non-trivial file. Say what it is, never
  how it works or who calls it. Skip it when the name already says so, as with
  small primitives and one-line hooks.
- **Functional comments**, left exactly as they are: `eslint-disable`,
  `@ts-expect-error`, `prettier-ignore`, and actionable `TODO:` / `FIXME:`.

When in doubt, delete the comment, unless it states a true invariant whose loss
would let someone reintroduce a bug.

## Plans (`docs/plans/`)

Work that spans several PRs keeps one plan file here. **Read the open plan before
starting related work.** A plan lists only what is left, so update it in the same
PR as the work:

- Remove what shipped and add one line under Done, with the PR.
- Remove what was dropped and add one line under Decisions, with the reason.
- Mark unchecked claims ⚠.
- When the work ends, mark the status closed and keep the file as the record.

The repo is public, so private notes and to-dos don't go here.
