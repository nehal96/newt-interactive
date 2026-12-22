---
paths:
  - "pages/api/**"
  - "lib/mcp.ts"
  - "lib/library/**"
  - "lib/designs/**"
  - "scripts/designs/**"
  - "vercel.json"
---

# Database, storage and MCP connectors

Both unlisted collections, the library and the design wall, share this setup.

Each MCP connector is a **Pages** API route that adapts Node req/res to the Web
`Request` mcp-handler expects. Don't move it to `app/`: an `app/` directory
makes Next force `strictNullChecks` into `tsconfig.json`, and this repo
doesn't type-check under it.

Locally, `vercel env pull .env.development.local` brings the database and Blob
credentials; `.env.local` is left alone.

**Functions run in `iad1` (`vercel.json`) because the Neon project is in AWS
`us-east-1`.** Every page rebuild and API call queries it, so a function region
on the other coast adds a cross-country round trip to each query. Move them
together.
