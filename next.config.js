const withMDX = require("@next/mdx")();

module.exports = withMDX({
  // Only `*.page.*` is a route, so a piece's figures can live in its route folder.
  pageExtensions: ["page.js", "page.jsx", "page.mdx", "page.ts", "page.tsx"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      ...(process.env.IMAGES_URL ? [{ protocol: "https", hostname: new URL(process.env.IMAGES_URL).hostname }] : []),
    ],
  },
});
