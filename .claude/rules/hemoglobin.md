---
paths:
  - "pages/essays/hemoglobin/**"
  - "docs/hemoglobin/**"
  - "public/structures/**"
  - "scripts/carve_anatomy_pdbs.py"
  - "scripts/generate_*_morph.py"
---

# The hemoglobin essay (`pages/essays/hemoglobin/figures/`)

The reference pattern for interactive-heavy work: narrative sections
(`anatomy/`, `catching/`, `release/`, `cooperativity/`, `quaternary/`) over
shared infrastructure.

- `molstar-engine.ts` / `molstar-chrome.ts` / `boot-queue.ts` — the shared Mol\*
  engine; `boot-queue.ts` caps concurrent plugin boots so a fast scroll past
  several viewers doesn't jank.
- `Lazy3DFigure.tsx` — each heavy player is `next/dynamic({ ssr: false })`, boots
  near the viewport, idles off-screen. Turbopack's production build breaks these.
- `MolstarPane.tsx` / `pane-gestures.ts` — every viewer renders through the pane,
  so the page scrolls over it and a failed boot shows a message with a retry.
- `palette.ts` for colour, `Term.tsx` for a term's first mention in prose.
- Cooperativity's charts are hand-rolled SVG on `cooperativity/chart.tsx`.
- Most PDBs in `public/structures/` are generated from `2HHB.pdb` by the Python
  scripts in `scripts/`. `iron.pdb`, `iron-pyrrole.pdb` and `iron-porphyrin.pdb`
  were carved by hand, so no script regenerates them.
- `anatomy/beats.ts` stays free of Mol\* imports to stay outside the lazy boundary.

**Read `docs/hemoglobin/molstar.md` before touching the 3D code.**
