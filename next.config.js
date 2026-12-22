const withMDX = require("@next/mdx")();

// Public files keep their names when regenerated (og cards, morph PDBs), so a
// day's cache, not immutable: a replaced file must reach readers.
const DAY_CACHE = {
  key: "Cache-Control",
  value: "public, max-age=86400, stale-while-revalidate=604800",
};

module.exports = withMDX({
  // Only `*.page.*` is a route, so a piece's figures can live in its route folder.
  // `*.dev.tsx` routes exist in `next dev` only: a production build never
  // bundles them, so their imports can't reshape the chunks real pages share.
  pageExtensions: [
    "page.js",
    "page.jsx",
    "page.mdx",
    "page.ts",
    "page.tsx",
    ...(process.env.NODE_ENV === "production" ? [] : ["dev.tsx"]),
  ],
  // Otherwise `next dev` writes an AGENTS.md into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
  },
  async headers() {
    return [
      {
        // `.pdb` otherwise goes out as application/vnd.palm, which isn't compressed.
        source: "/structures/:file*",
        headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }, DAY_CACHE],
      },
      { source: "/images/:file*", headers: [DAY_CACHE] },
    ];
  },
});
