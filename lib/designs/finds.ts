// Images turned up by research, waiting to be picked: links and thumbnails only, nothing downloaded. Server-only.
import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { z } from "zod";

export const DECISIONS = ["new", "wanted", "skipped"] as const;
export type Decision = (typeof DECISIONS)[number];

export type Find = {
  id: string;
  /** What was being looked for, e.g. "Jane Richardson", or "Jane Richardson: drawings" when a search has parts. */
  batch: string;
  title: string;
  thumb_url: string;
  image_url: string;
  source_url: string | null;
  motion_url: string | null;
  width: number | null;
  height: number | null;
  decision: Decision;
  created_at: string;
};

export const FIND = z.object({
  title: z.string().trim().min(1),
  thumb_url: z.string().url().describe("A small version on the source's own site, 300 to 500px"),
  image_url: z.string().url().describe("The largest version, fetched only if it is picked"),
  source_url: z.string().url().nullish(),
  motion_url: z.string().url().nullish().describe("The moving version (MP4, WebM or GIF) when the piece is animated; the images are then stills from it"),
  width: z.number().int().positive().nullish().describe("Of the largest version"),
  height: z.number().int().positive().nullish(),
});

// A skipped find stays in the table so the same image is never offered twice.
export const SCHEMA = `
create table if not exists design_finds (
  id text primary key,
  batch text not null,
  title text not null,
  thumb_url text not null,
  image_url text not null unique,
  source_url text,
  motion_url text,
  width int,
  height int,
  decision text not null default 'new' check (decision in ('new', 'wanted', 'skipped')),
  created_at timestamptz not null default now()
)`;

async function query(text: string, params: unknown[] = []) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return (await neon(url).query(text, params)) as Find[];
}

/** The latest search first. "Jane Richardson: drawings" and "Jane Richardson: data" are one search. */
export const listFinds = (decision: Decision) =>
  query(
    `select * from design_finds where decision = $1
     order by max(created_at) over (partition by split_part(batch, ':', 1)) desc, min(created_at) over (partition by batch), created_at, id`,
    [decision],
  );

export const getFind = async (id: string) => (await query("select * from design_finds where id = $1", [id]))[0];

/** Adds what hasn't been offered before, and returns only those. */
export async function addFinds(batch: string, finds: z.infer<typeof FIND>[]) {
  const added: Find[] = [];
  for (const f of finds) {
    const rows = await query(
      `insert into design_finds (id, batch, title, thumb_url, image_url, source_url, width, height, motion_url)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict (image_url) do nothing returning *`,
      [crypto.randomBytes(5).toString("hex"), batch, f.title, f.thumb_url, f.image_url, f.source_url ?? null, f.width ?? null, f.height ?? null, f.motion_url ?? null],
    );
    added.push(...rows);
  }
  return added;
}

export const decideFinds = (ids: string[], decision: Decision) =>
  query("update design_finds set decision = $2 where id = any($1) returning *", [ids, decision]);

/** Once a picked find has become a design, it has nothing left to say. */
export const closeFind = (id: string) => decideFinds([id], "skipped");
