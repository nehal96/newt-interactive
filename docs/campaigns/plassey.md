# The Plassey campaign

A full-screen, Age of Empires II–style retelling of the Battle of Plassey
(23 June 1757) and Siraj ud-Daula's flight, in 18 steps across two chapters.
Every fact comes from chapter 3 of William Dalrymple's *The Anarchy*; the
notes step lists the sources and where they disagree.

## Shape

- **Page:** `pages/campaigns/plassey/index.page.tsx` — a hand-built route with
  no `PageShell`, since the map fills the viewport. It loads its own display
  face (IM Fell English) and lazy-mounts the figure with `ssr: false`.
- **Figure:** `figures/PlasseyCampaign.tsx` renders the static DOM (stage,
  loading note, minimap, text panel) and hands it to the engine. Elements are
  found by `data-el`, never by id.
- **Engine:** `figures/engine/`, plain ES modules on PixiJS 8.
  - `core.js` — projection, easing, seeded noise, procedural ground textures.
  - `battle.js` — the battle's geography, painted terrain, armies and steps.
  - `flight.js` — the regional map, fog of war, Siraj's trail and the second
    chapter's steps. Built lazily on first entry.
  - `main.js` — loads the sheets, owns the camera, panel, labels, minimap and
    the zoom between chapters. `start()` returns a dispose function.
- **Sprites:** `public/campaigns/plassey/sprites/` — one WebP atlas per model
  plus `sprites.json` (cell size, anchor, frame order, animations, directions).

## Scales

Two maps, both north-up in the same 2:1 dimetric projection (24 px per metre
at zoom 1):

| map | km → diorama metres | what a figure means |
| --- | --- | --- |
| battle | 1 km → 45 m (`KM`) | ~100 men; every gun drawn |
| flight | 1 km → 2 m (`KF`) | towns and boats drawn far larger than life |

`BKM()` places the battle's km grid at Plassey on the regional map. Leaving the
battle forwards nests the live battle container inside the regional one at
scale `2/45`, shrinks it into the dark, then reveals the regional map; going
back fades to black.

## Sprites

The models are three.js scenes in `scripts/campaigns/sprites/baker.js`, rendered
headless in eight directions (sun and sky-dome occlusion baked in, shadows on a
separate pass).

```bash
node scripts/campaigns/sprites/bake.mjs                 # every sheet (several minutes)
node scripts/campaigns/sprites/bake.mjs camel,boat      # just these
python3 scripts/campaigns/sprites/review.py camel 0.5 /tmp/review.png
```

`bake.mjs` uses the article-export Chrome launcher, so `CHROME_BIN` applies.

## Known gaps

- The engine is untyped JavaScript ported from the prototype; converting it to
  TypeScript module by module is the next tidy.
- The sprite set is ~6 MB and both terrain canvases stay resident after the
  first chapter change; older phones may struggle.
- The regional river is drawn much wider than the battle's, so the two don't
  line up during the zoom.
