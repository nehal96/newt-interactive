import type { GetServerSideProps } from "next";
import { catalogueEntries } from "@lib/content";
import { artistsOf } from "@lib/designs/artists";
import { wallDesigns } from "@lib/designs/db";
import { ABOUT, ARTISTS, WALL_PATH, artistPath, toDesign } from "@lib/designs/design";
import { SITE_URL } from "@lib/links";

type Entry = { href: string; published: string };

const day = (t: string | null) => (t ? new Date(t).toISOString().slice(0, 10) : undefined);

/** The wall, its about card, the list of artists, every artist and every piece. The site's own pages stand without them. */
async function wallEntries(): Promise<Entry[]> {
  try {
    const rows = await wallDesigns();
    if (!rows.length) return [];
    const changed = new Map(rows.map((r) => [r.slug!, day(r.updated_at) ?? day(r.placed_at)!]));
    const latest = [...changed.values()].sort().pop()!;
    const artists = [...artistsOf(rows.map(toDesign)).values()];
    return [
      { href: WALL_PATH, published: latest },
      { href: `${WALL_PATH}/${ABOUT}`, published: latest },
      { href: `${WALL_PATH}/${ARTISTS}`, published: latest },
      ...artists.map((a) => ({ href: artistPath(a.slug), published: a.slugs.map((s) => changed.get(s)!).sort().pop()! })),
      ...rows.map((r) => ({ href: `${WALL_PATH}/${r.slug}`, published: changed.get(r.slug!)! })),
    ];
  } catch {
    return [];
  }
}

async function buildSitemap() {
  const entries = [
    { href: "/", published: catalogueEntries[0]?.published },
    ...catalogueEntries,
    ...(await wallEntries()),
  ];

  const urls = entries
    .map(
      ({ href, published }) => `  <url>
    <loc>${SITE_URL}${href === "/" ? "" : href}</loc>
    <lastmod>${published}</lastmod>
  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=86400, stale-while-revalidate=604800"
  );
  res.write(await buildSitemap());
  res.end();

  return { props: {} };
};

export default function Sitemap() {
  return null;
}
