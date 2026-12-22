// The people and studios behind the pieces, as the wall's own records describe them. Pure: the server and browser share it.
import type { Design } from "./design";

export const LINK_KINDS = ["shop", "agent", "studio", "work", "more"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** What we hold about an artist beyond their pieces. Everything is optional: a page works with none of it. */
export type ArtistInfo = {
  slug: string;
  /** Their own words about themselves or their work, copied exactly unless aboutAdapted. Needs aboutUrl, shown as its credit. */
  about: string | null;
  aboutUrl: string | null;
  /** Put into the third person, or made to stand on its own: the meaning is the source's, the wording isn't quite. */
  aboutAdapted: boolean;
  website: string | null;
  /** Social profiles carry no kind: their host picks the icon. */
  links: { label: string; url: string; kind?: LinkKind }[];
  /** Why Nehal admires the work, in Nehal's own words. */
  note: string | null;
  /** For someone no longer working: "1904–1985". */
  lived: string | null;
  /** Where the name files in the list, when its last word is wrong: "Ramón y Cajal". */
  sortAs: string | null;
};

export type Artist = {
  name: string;
  slug: string;
  /** Every piece with them among its makers, oldest first. */
  slugs: string[];
  /** What they did, the most frequent first. */
  roles: string[];
  from: number | null;
  to: number | null;
  /** Where the work appeared, the most frequent first. */
  publications: string[];
};

export const artistSlug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const byCount = (counts: Map<string, number>) => [...counts].sort((a, b) => b[1] - a[1]).map(([k]) => k);
const tally = (m: Map<string, number>, k: string | null | undefined) => k && m.set(k, (m.get(k) ?? 0) + 1);

type Credited = Pick<Design, "slug" | "title" | "makers" | "publication" | "year">;

export function artistsOf(designs: Credited[]): Map<string, Artist> {
  const found = new Map<string, Artist & { r: Map<string, number>; p: Map<string, number>; d: Credited[] }>();
  for (const d of designs) {
    for (const m of d.makers) {
      const slug = artistSlug(m.name);
      if (!slug) continue;
      const a = found.get(slug) ?? { name: m.name, slug, slugs: [], roles: [], from: null, to: null, publications: [], r: new Map(), p: new Map(), d: [] };
      if (a.d.includes(d)) continue;
      a.d.push(d);
      tally(a.r, m.role);
      tally(a.p, d.publication);
      found.set(slug, a);
    }
  }
  const out = new Map<string, Artist>();
  for (const [slug, { name, r, p, d }] of found) {
    const years = d.map((x) => x.year).filter((y): y is number => y != null);
    const ordered = [...d].sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || a.title.localeCompare(b.title));
    out.set(slug, {
      name,
      slug,
      slugs: ordered.map((x) => x.slug),
      roles: byCount(r),
      from: years.length ? Math.min(...years) : null,
      to: years.length ? Math.max(...years) : null,
      publications: byCount(p),
    });
  }
  return out;
}

const COMPANY = /\b(ltd|inc|studio|studios|project|lab|labs|group|press|magazine|sons|company|co)\b\.?|&/i;

/** The word a name files under: a person's surname, a company's first word. */
export const sortKeyOf = (name: string, info?: Pick<ArtistInfo, "sortAs"> | null) => {
  const bare = name.replace(/\s*\([^)]*\)/g, "").trim();
  const key = info?.sortAs ?? (COMPANY.test(bare) ? bare : (bare.split(/\s+/).pop() ?? bare));
  return key.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
};

export const yearsOf = (a: Pick<Artist, "from" | "to">) => (a.from == null ? null : a.from === a.to ? `${a.from}` : `${a.from}–${a.to}`);
