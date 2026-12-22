---
paths:
  - "viz/campaign/**"
  - "pages/campaigns/**"
  - "scripts/campaigns/**"
  - "docs/campaigns/**"
---

# Campaigns (`viz/campaign/`, `pages/campaigns/`)

Full-screen map stories rather than articles. The engine is `viz/campaign/`
(PixiJS, loaded lazily); a campaign is a piece folder whose MDX holds one
`<Step>` per step and whose `figures/` holds the staging as data, keyed by the
same step ids. Sprites and grounds are baked offline, never computed in the
reader's browser. Plassey is unlisted (`UNLISTED` in
`scripts/check-content.mjs`) until it gets a catalogue row and a motif.
**Read `docs/campaigns/README.md` before touching the engine or a bake** —
the maps run at different scales and the chapter zoom depends on that ratio.
