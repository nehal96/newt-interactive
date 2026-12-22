# Newt Interactive

The source of [newtinteractive.com](https://www.newtinteractive.com), a site of
interactive science essays. The prose is MDX. The figures are React components
that sit inline with the text: SVG charts, 3D structures in Mol\* and
react-three-fiber, and flow diagrams.

## Run it

Needs Node 22 or later.

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # types, import layers and content checks
npm run build    # production build
```

The essays need no setup. The library and the design wall read a Postgres
database, so those pages, and a full production build, need `DATABASE_URL`. With
access to the Vercel project, `vercel env pull .env.development.local` fetches it.

## Layout

| Folder | Holds |
| --- | --- |
| `pages/` | Each piece in its own folder: prose, `meta.ts` and figures |
| `viz/` | What figures are built from: charts, slides, flow diagrams, campaign maps |
| `ui/` | Shared controls, prose styles and page layout |
| `lib/` | Plain TypeScript: the catalogue, data access and helpers |
| `scripts/` | Checks, social cards, article export and structure generation |
| `docs/` | Longer references and plans |

`npm run new:piece block my-slug` starts a new piece.

[`CLAUDE.md`](CLAUDE.md) explains the architecture and the project's rules.
`.claude/rules/` covers each area in more depth, including the
[design system](.claude/rules/design-system.md).
