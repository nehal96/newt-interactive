// What we hold about each artist beyond their pieces: their site and their own words. Server-only.
import { neon } from "@neondatabase/serverless";
import type { ArtistInfo } from "./artists";

export const SCHEMA = `
create table if not exists artists (
  slug text primary key,
  about text,
  about_url text,
  about_adapted boolean not null default false,
  website text,
  links jsonb not null default '[]',
  note text,
  lived text,
  sort_as text,
  updated_at timestamptz not null default now(),
  check (about is null or about_url is not null)
)`;

type Row = { slug: string; about: string | null; about_url: string | null; about_adapted: boolean; website: string | null; links: ArtistInfo["links"]; note: string | null; lived: string | null; sort_as: string | null };

const toInfo = (r: Row): ArtistInfo => ({
  slug: r.slug, about: r.about, aboutUrl: r.about_url, aboutAdapted: r.about_adapted, website: r.website, links: r.links, note: r.note, lived: r.lived, sortAs: r.sort_as,
});

async function query(text: string, params: unknown[] = []) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return ((await neon(url).query(text, params)) as Row[]).map(toInfo);
}

export const allArtistInfo = () => query("select * from artists order by slug");

export const getArtistInfo = async (slug: string) => (await query("select * from artists where slug = $1", [slug]))[0] ?? null;

export const FIELDS = ["about", "about_url", "about_adapted", "website", "links", "note", "lived", "sort_as"] as const;
export type ArtistFields = Partial<Record<(typeof FIELDS)[number], unknown>>;

export async function saveArtistInfo(slug: string, fields: ArtistFields) {
  const cols = FIELDS.filter((k) => fields[k] !== undefined);
  const values = cols.map((c) => (c === "links" ? JSON.stringify(fields[c]) : fields[c]));
  const set = cols.map((c, i) => `${c} = $${i + 2}`).join(", ");
  return (
    await query(
      `insert into artists (slug${cols.map((c) => `, ${c}`).join("")}) values ($1${cols.map((_, i) => `, $${i + 2}`).join("")})
       on conflict (slug) do update set ${set || "slug = excluded.slug"}, updated_at = now() returning *`,
      [slug, ...values],
    )
  )[0];
}
