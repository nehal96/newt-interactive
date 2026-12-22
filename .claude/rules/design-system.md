---
paths:
  - "{pages,ui,viz}/**/*.{tsx,jsx,js,mdx,css}"
  - "pages/**/figures/**"
  - "viz/**"
  - "styles/**"
  - "tailwind.config.js"
  - "mdx-components.tsx"
  - "lib/fonts.ts"
  - "lib/motifs.ts"
---

# Design system

The site's visual rules, one line each. `/kit` on the dev server shows every
shared control. Reasons and history live in the plan Decisions, not here: when a
review settles a design question, the rule changes here in the same PR.

## Colour

- **The neutrals are tokens.** `paper`, `white`, `ink`, `glass`, `card` and
  `slate` read an `r g b` triple from `styles/globals.css`. A new shade needs its
  variable there too, or its class renders no colour.
- **`ink` frames the page; `slate` is the UI inside figures** (Slider, Tabs,
  Dialog, Sheet, Popover, tooltips, Flow nodes).
- **Text steps:** `ink-900` titles and untagged text, `ink-700` prose,
  `ink-500` subtitles and secondary text, `ink-400` small secondary text (dates,
  counts, the footer). `ink-400` sits below AA on purpose.
- **Never set a page background.** `bg-paper` is on `<body>`.
- **Palette files own figure colours.** Every hemoglobin colour comes from its
  `palette.ts`, and the flow diagrams' neutrals from `FLOW` (`viz/flow/palette.ts`).
  New figure colours go in a palette file, not as hex in a component. An outside
  interactive is rebuilt on the site's tokens; its own hexes don't come across.
- **A colour decided in `lib/` travels as a CSS variable** (`--accent`), never a
  class: Tailwind's content globs don't cover `lib/`. Dynamic class names need the
  `safelist`.
- **Page themes** set `data-theme` on `<html>` from the figure that offers them,
  and clear it when that figure unmounts. Only Circuit Evolution has one
  (`evangelion`): it swaps the neutral tokens, so chrome, prose and controls
  follow without their own branches.

## Type

- **Four registers:** `font-title` titles, `font-ui` subtitles and dates,
  `font-mono` labels and code, `font-body` prose.
- **A new face** needs a `next/font` loader in `lib/fonts.ts` and a key in
  `tailwind.config.js`: next/font hashes family names, so a family named directly
  in Tailwind won't resolve. Its class goes on `<html>` in `_document.page.tsx`,
  or Radix portals into `<body>` lose it.
- **Bold in prose is weight 500.** Avenir has no semibold, so 700 renders as Heavy.
- **The article subtitle is 17/19 px**, `font-light`.
- **Markdown headings are offset:** `###` → `H2`, `####` → `H3`. One `<h1>` per
  page; index rows are `<h2>`.

## Layout

- **Columns:** `max-w-prose` (45rem) for essays, `max-w-column` (46rem) for the
  navbar, footer and 404. The homepage and its wall window stop at 82rem.
- **The index meta line has no middots:** kind, extent and date are separated by
  their registers and a `gap-x-4`.
- **Every figure is a `Figure`** (`@ui/layout`): `width="xl"` (36rem) for a single
  chart, `"wide"` for side-by-side work. Article-export finds figures by their
  `<figure>`.
- **A figure goes after the paragraph that makes its point**, never before it.

## Figures

- **Figures sit on the paper:** no white fill, no frame. Exceptions: interactive
  canvases (the React Flow diagrams, the blocks' simulator panels) keep a thin
  `border-slate-200` frame; white stays for the T↔R tab thumb and the
  `PartsManifest` frame.
- **The Mol\* canvas clears to `PAPER`**, which must equal `--paper`, or the
  canvas shows as a rectangle.
- **Charts are hand-rolled SVG** on `viz/chart`, not a chart library. Chart text
  goes through `useTextScale` / `scaledFont`: never below its design size on a
  phone, at most 1.6×.
- **Static by default.** Keep an interaction only where moving one control shows
  a cause.
- **Figure text is short and plain:** subtitles, panel notes and captions.
- **A figure never captures the page's scroll:** a plain wheel or a vertical swipe
  over a 3D pane or canvas scrolls the page.
- **Accessible names:** an SVG figure is `role="img"` with a `<title>` and
  `<desc>`; a 3D pane is `role="img"` with an `aria-label`; an icon-only button has
  an `aria-label` and its icon is `aria-hidden`.

## Controls (`@ui/controls`)

| Job | Use |
| --- | --- |
| One of N, on the paper | `Segmented` (`pill`) |
| One of N, inside a grey panel | `Segmented variant="tabs"` |
| A filter keyed to a series colour | `Chip` |
| A labelled parameter ("β: 20.0") | `ParamSlider`, with a spoken `name` |
| Any other slider | `Slider` with `label`; colour through `--accent` |
| A labelled switch | `Switch` + `Label htmlFor` |
| Maths behind a prose phrase | `Derivation` (side panel) |
| A footnote | `TippyTooltip` (name kept for MDX and article-export) |
| A note the reader can open | `Accordion` (`variant="prose"` in prose) |
| A React Flow canvas | `FlowCanvas` (`@viz/flow`), so the page still scrolls |

## Motion

- **Ease out**, usually `ease-out-quint`; never ease in.
- **Under 300 ms**, and exits faster than entrances (Sheet: 300 ms in, 200 ms out).
- **No travel unless its direction means something**, and no animation per
  keystroke.
- **Reduced motion** is handled once, in `globals.css`.

## Homepage

The featured piece is a blush card that stays in view on the left while the list
scrolls on the right. Below `lg` they stack.

Each row has a small line drawing from `lib/plots.ts`, drawn by `ui/site/PlotArt/`:
ink lines on paper, with `pen` red only for what the hover brings out. It plays
once on hover or focus, and on touch screens once as it scrolls into view. A
motif with no plot falls back to its cover.

`ui/site/HemePanel/` is a red outline drawing of the heme, and stays one: don't give
it the essay's solid, element-coloured look. It moves only when dragged or clicked.

## Covers (`ui/site/CoverArt/`)

Drawn, not screenshotted: inline SVG from three primitives (node, edge, field),
so a new piece is a ~20-line motif (`art: "<motif>"`, or `cover: "<path>"` as the
escape hatch). The motif ramp is literal hex on purpose; colours outside it take
token classes (`fill-paper`, `stroke-ink-400`).

- **No text inside the art:** illegible at the 160px thumb, sliced by any crop.
- **Everything inside the safe band** (x 40–280, y 30–150 of 320×180), so one
  drawing serves thumb and featured sizes.
- **Space repetitions by their edges, not their centres:** they're different
  widths, so centre spacing clumps the wide ones.
- **Exactly one red element**, on the thing worth looking at. Indigo carries
  structure.
