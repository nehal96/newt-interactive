# Campaigns

Full-screen map stories in the manner of Age of Empires II: a diorama of
pre-rendered figures on a painted ground, a text panel, and a step counter.
The engine is `viz/campaign/`; a campaign is a piece folder that supplies data
and prose. Plassey (`pages/campaigns/plassey/`) is the first.

## A campaign is data plus prose

- **Prose** is the piece's `index.page.mdx`: one `<Step id when title>` per
  step, in order, with `<Q>` for a quotation and `<Note>` for an aside on
  reading the map. The default export wraps it in `CampaignLayout`.
- **Staging** is a `Campaign` object (`viz/campaign/types.ts`): sides and
  their colours, a `Role` per sprite (pace, gait, muzzle), the maps, and one
  `Stage` per step with the same ids as the MDX. In development the panel
  logs an error if the two lists differ.
- **Maps** are in km of real country, east and north, squeezed by `scale`
  metres of diorama per km around an `origin`. Formations, actors, labels,
  arrows and cameras are all written in km.
- **Formations** (`map.formations`) are bodies that persist across a map's
  steps. `keys` is keyed by step id, and a step without a key holds the last
  one. A key is a block centre or a named layout (with `at` as a shift),
  plus a state: `idle`, `fire`, `charge` or `rout`. `falls` names the figures
  that die at a step.
- **Actors** (`stage.actors`) live for one step: a figure at a point, or one
  that sets off along a path after `delay`. `vision` lifts fog, `trail`
  leaves dots, `torch` glows after dark.

A step either sets its `camera` by hand (east, north, zoom) or leaves it out
and is framed: the camera fits the step's labels, arrows and any extra
`frame` points into the open map beside the panel (above it on a phone), so
the framing holds at every screen size. Prefer framing; reach for `frame`
when what matters isn't labelled, like the Nawab's gun arc at the cannonade.

The URL hash is the step id (`/campaigns/plassey#storm`).

## Baked, not computed

Nothing heavy is computed in the reader's browser. Two bakes produce
everything the runtime fetches:

```bash
node scripts/campaigns/sprites/bake.mjs           # sprite sheets (about 30 min)
node scripts/campaigns/sprites/bake.mjs camel     # just these
npm run dev
node scripts/campaigns/bake-ground.mjs plassey    # grounds (dev server up)
```

- **Sprites.** `scripts/campaigns/sprites/baker.js` builds each model in
  three.js and renders it from the fixed 2:1 dimetric angle in eight
  directions, with sky-dome occlusion and a separate shadow pass. Every frame
  is trimmed to its pixels on even edges and packed into pages, written at 48
  px per metre under `2x/` and at half size under `1x/`. `sprites.json`
  records each frame's page, rectangle and trim; the frame order (every
  animation, direction and frame, then one shadow per animation and
  direction) is shared by the baker and `engine/sprites.ts`.
- **Ground.** The piece's `figures/bake/*.ts` paint each map with the kit in
  `viz/campaign/paint/ground.ts` and decide where scenery stands. The capture
  surface `/campaigns/<slug>/ground` (404 in production) runs them, and the
  script writes `public/campaigns/<slug>/<map>/ground.webp` and
  `ground.json` (scenery placements and water samples for glints). All
  randomness is seeded, so a re-bake reproduces the map.

## Runtime (`viz/campaign/engine/`)

PixiJS 8, loaded lazily by `Campaign.tsx` after the panel has rendered.

- **Per-map loading.** A map's ground and only the sheets its scenery, forces
  and actors use are fetched as it is entered; the next chapter is fetched a
  step or two ahead, and a chapter further away is released, GPU and decoded
  bitmap both. Phones and 1× screens get the `1x` sheets.
- **Two transitions.** Moving into a map that declares the current one as its
  `inset` nests the live inner map at the ratio of their scales and zooms out
  into the outer one. Any other change fades through black.
- **Rendering only while something moves.** Camera tweens, marching, firing,
  smoke, rain, fades and labels keep the loop at full rate; otherwise it
  drops to 15 Hz for glints and firelight.
- `Formations`, `Actors`, `Fog`, `Labels` and `Minimap` each own one concern;
  `runtime.ts` runs the steps, the camera, light and weather.

## Scales

Plassey's two maps share the same projection at different scales:

| map | km → diorama metres | what a figure means |
| --- | --- | --- |
| battle | 1 km → 45 m | ~100 men; every gun drawn |
| flight | 1 km → 2 m | towns and boats drawn far larger than life |

The flight map's `inset.offset` places the battle's km grid at Plassey, so
the zoom between chapters lands the battlefield on its dashed outline.

## Sources (Plassey)

Every fact comes from chapter 3 of William Dalrymple's *The Anarchy*; the
notes step lists the sources and where they disagree.

## Known gaps

- The regional river is drawn much wider than the battle's, so the two don't
  line up during the zoom.
- The 2x sheets for the flight chapter are still the largest single cost;
  boats carry wide transparent oar sweeps that trimming can't remove.
