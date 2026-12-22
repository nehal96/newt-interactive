---
paths:
  - "pages/nehals-library/**"
  - "lib/library/**"
  - "pages/api/library/**"
  - "pages/api/mcp/*.ts"
---

# Nehal's Library (`pages/nehals-library/`)

An unlisted page of every book on the shelves. **Its data is not in the repo.**
Rows live in a Neon Postgres `books` table (`lib/library/db.ts`), covers in a
**public** Vercel Blob store (a private store rejects public uploads, and the
access mode is fixed at creation). The page is ISR: `getStaticProps` reads the
table, and every write regenerates it through `/api/library/revalidate`.

Books are added by talking to Claude, not by editing code. The MCP connector at
`/api/mcp/<LIBRARY_MCP_SECRET>` exposes lookup, add, update, cover and search
tools; its `INSTRUCTIONS` hold the edition rules (the record describes the
owned copy, so cover and publisher must match the photo). The secret in the
path is the only auth — rotate the env var to revoke it.
