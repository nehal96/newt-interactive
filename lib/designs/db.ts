// Design in Biology storage: one `designs` table in the same Neon database as the library. Server-only.
import { neon } from "@neondatabase/serverless";
import type { Design, Detail, Format, Maker } from "./design";
import { publicUrl } from "./storage";

export type DesignRow = {
  id: string;
  /** Set once, when the piece first goes on the wall: it is the piece's URL. */
  slug: string | null;
  status: "inbox" | "wall";
  title: string | null;
  makers: Maker[];
  publication: string | null;
  issue: string | null;
  series: string | null;
  competition: string | null;
  award: string | null;
  year: number | null;
  circa: boolean;
  format: Format | null;
  subject: string | null;
  description: string | null;
  note: string | null;
  tags: string[];
  details: Detail[];
  latin: string[];
  credit: string | null;
  source_url: string | null;
  source_text: string | null;
  original_url: string;
  image_base: string;
  image_widths: number[];
  image_width: number;
  image_height: number;
  color: string;
  palette: string[];
  placed_at: string | null;
  created_at: string;
  updated_at: string;
};

export const WRITABLE = [
  "title", "makers", "publication", "issue", "series", "competition", "award", "year", "circa", "format", "subject", "description", "note", "tags", "details", "latin",
  "credit", "source_url", "source_text",
] as const;
export type Writable = Partial<Pick<DesignRow, (typeof WRITABLE)[number]>>;

export type StoredImage = Pick<
  DesignRow,
  "original_url" | "image_base" | "image_widths" | "image_width" | "image_height" | "color" | "palette"
>;

export const SCHEMA = `
create table if not exists designs (
  id text primary key,
  slug text unique,
  status text not null default 'inbox' check (status in ('inbox', 'wall')),
  title text,
  makers jsonb not null default '[]',
  publication text,
  issue text,
  series text,
  competition text,
  award text,
  year int,
  circa boolean not null default false,
  format text,
  subject text,
  description text,
  note text,
  tags text[] not null default '{}',
  details jsonb not null default '[]',
  latin text[] not null default '{}',
  credit text,
  source_url text,
  source_text text,
  original_url text not null,
  image_base text not null,
  image_widths int[] not null,
  image_width int not null,
  image_height int not null,
  color text not null,
  palette text[] not null default '{}',
  placed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'inbox' or (slug is not null and title is not null))
)`;

// Image columns hold bucket keys; everything reading a row gets URLs. keyOf() in storage.ts maps them back.
const withUrls = (r: DesignRow): DesignRow => ({ ...r, original_url: publicUrl(r.original_url), image_base: publicUrl(r.image_base) });

async function query(text: string, params: unknown[] = []) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return ((await neon(url).query(text, params)) as DesignRow[]).map(withUrls);
}

// The driver would otherwise send these arrays as Postgres arrays.
const JSONB = new Set(["makers", "details"]);
const param = (column: string, value: unknown) => (JSONB.has(column) ? JSON.stringify(value) : value);

export const wallDesigns = () => query("select * from designs where status = 'wall' order by placed_at, id");

export const inboxDesigns = () => query("select * from designs where status = 'inbox' order by created_at");

export const getDesign = async (id: string) => (await query("select * from designs where id = $1 or slug = $1", [id]))[0];

export async function insertDesign(id: string, image: StoredImage, fields: Writable = {}) {
  const row: Record<string, unknown> = { id, ...image };
  for (const k of WRITABLE) if (fields[k] !== undefined) row[k] = fields[k];
  const cols = Object.keys(row);
  const values = cols.map((c) => param(c, row[c]));
  return (await query(`insert into designs (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning *`, values))[0];
}

export async function updateDesign(id: string, fields: Writable) {
  const cols = WRITABLE.filter((k) => fields[k] !== undefined);
  if (cols.length === 0) return getDesign(id);
  const set = cols.map((c, i) => `${c} = $${i + 2}`).join(", ");
  return (await query(`update designs set ${set}, updated_at = now() where id = $1 returning *`, [id, ...cols.map((c) => param(c, fields[c]))]))[0];
}

export const placeDesign = async (id: string, slug: string) =>
  (
    await query(
      `update designs set status = 'wall', slug = coalesce(slug, $2), placed_at = coalesce(placed_at, now()), updated_at = now()
       where id = $1 returning *`,
      [id, slug],
    )
  )[0];

export const unplaceDesign = async (id: string) =>
  (await query("update designs set status = 'inbox', placed_at = null, updated_at = now() where id = $1 returning *", [id]))[0];

export const deleteDesign = async (id: string) => (await query("delete from designs where id = $1 returning *", [id]))[0];

export const toDesign = (r: DesignRow): Design => ({
  slug: r.slug!,
  title: r.title!,
  makers: r.makers,
  publication: r.publication,
  issue: r.issue,
  series: r.series,
  competition: r.competition,
  award: r.award,
  year: r.year,
  circa: r.circa,
  format: r.format,
  subject: r.subject,
  description: r.description,
  note: r.note,
  tags: r.tags,
  details: r.details,
  latin: r.latin,
  credit: r.credit,
  sourceUrl: r.source_url,
  sourceText: r.source_text,
  palette: r.palette,
  image: { base: r.image_base, widths: r.image_widths, width: r.image_width, height: r.image_height, color: r.color },
});
