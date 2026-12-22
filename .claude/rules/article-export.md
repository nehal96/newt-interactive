---
paths:
  - "scripts/article-export/**"
  - "ui/prose/**"
  - "ui/layout/**"
---

# Article export (`scripts/article-export/`)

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
