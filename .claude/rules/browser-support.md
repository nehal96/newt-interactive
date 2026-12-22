---
paths:
  - "package.json"
  - "postcss.config.js"
  - "tailwind.config.js"
  - "styles/**"
  - "ui/site/Navbar/**"
---

# The browserslist floor

`package.json` pins `safari >= 15.4` and `ios_saf >= 15.4`. **Don't "modernise"
that query to `last N versions` or `defaults` alone.** Safari is on 26.x, so those
resolve to Safari 26 only, and autoprefixer stops emitting
`-webkit-backdrop-filter`. Safari needed that prefix until 18.0. Without it, the
navbar's frosted glass becomes a flat translucent pane on Safari and iOS below 18,
and the build gives no warning.

Writing the prefix by hand doesn't help. Autoprefixer deletes any prefixed
declaration its targets say is unnecessary (`remove: true` is its default), so the
query is the only thing that controls it.
