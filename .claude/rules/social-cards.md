---
paths:
  - "ui/site/CoverArt/**"
  - "lib/motifs.ts"
  - "scripts/og-cards.mjs"
  - "pages/og-card.page.tsx"
  - "public/images/og/**"
---

# Social cards (`scripts/og-cards.mjs`)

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
