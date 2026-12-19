// Design in Biology storage: one `designs` table in the same Neon database as the library. Server-only.
import { neon } from "@neondatabase/serverless";
import type { Detail, Format, Maker } from "./design";
import { publicUrl } from "./storage";

export type DesignRow = {
  id: string;
  /** Set once, when the piece first goes on the wall: it is the piece's URL. */
  slug: string | null;
  /** "later" is set aside: ready or not, it waits until Nehal comes back to it. */
  status: "inbox" | "later" | "wall";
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
  /** The moving version of an animated piece, kept as its source served it. The image is then a still from it. */
  motion_url: string | null;
  /** A small H.264 copy of the animation that the wall plays. Made from motion_url by `npm run designs -- videos`. */
  video_url: string | null;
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
> & { motion_url?: string; video_url?: string };

export const SCHEMA = `
create table if not exists designs (
  id text primary key,
  slug text unique,
  status text not null default 'inbox' check (status in ('inbox', 'later', 'wall')),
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
  motion_url text,
  video_url text,
  color text not null,
  palette text[] not null default '{}',
  placed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'wall' or (slug is not null and title is not null))
)`;

// Image columns hold bucket keys; everything reading a row gets URLs.
const withUrls = (r: DesignRow): DesignRow => ({ ...r, original_url: publicUrl(r.original_url), image_base: publicUrl(r.image_base), motion_url: r.motion_url && publicUrl(r.motion_url), video_url: r.video_url && publicUrl(r.video_url) });

async function run(text: string, params: unknown[] = []) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return (await neon(url).query(text, params)) as Record<string, unknown>[];
}

const query = async (text: string, params: unknown[] = []) => ((await run(text, params)) as DesignRow[]).map(withUrls);

// The driver would otherwise send these arrays as Postgres arrays.
const JSONB = new Set(["makers", "details"]);
const param = (column: string, value: unknown) => (JSONB.has(column) ? JSON.stringify(value) : value);

export const wallDesigns = () => query("select * from designs where status = 'wall' order by placed_at, id");

/** Changes when a piece goes onto the wall, comes off it, or is edited. A write that leaves updated_at alone goes unseen by the wall's pages. */
export async function wallStamp() {
  const [r] = await run("select count(*)::int as n, max(updated_at)::text as at from designs where status = 'wall'");
  return `${r.n}:${r.at}`;
}

const LIGHT = [
  "slug", "title", "makers", "publication", "issue", "series", "year", "circa", "format", "subject", "latin", "palette[1:1] as palette",
  "original_url", "image_base", "image_widths", "image_width", "image_height", "motion_url", "video_url", "color", "placed_at", "updated_at",
].join(", ");
const UNREAD = { competition: null, award: null, description: null, note: null, tags: [], details: [], credit: null, source_url: null, source_text: null };

/** The wall in the order wallDesigns gives, with the words only a card shows left empty and only the first colour of each palette. */
export const lightWallDesigns = async () =>
  (await query(`select ${LIGHT} from designs where status = 'wall' order by placed_at, id`)).map((r) => ({ ...r, ...UNREAD }) as DesignRow);

export const getWallDesign = async (slug: string) => (await query("select * from designs where status = 'wall' and slug = $1", [slug]))[0];

export const inboxDesigns = () => query("select * from designs where status = 'inbox' order by created_at");

export const laterDesigns = () => query("select * from designs where status = 'later' order by created_at");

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

export const unplaceDesign = async (id: string, to: "inbox" | "later" = "inbox") =>
  (await query("update designs set status = $2, placed_at = null, updated_at = now() where id = $1 returning *", [id, to]))[0];

export const deleteDesign = async (id: string) => (await query("delete from designs where id = $1 returning *", [id]))[0];
