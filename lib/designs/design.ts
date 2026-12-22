// Design in Biology: the vocabulary, and the shape a piece has in the browser.

import type { DesignRow } from "./db";

export const WALL_PATH = "/design-in-biology";
export const ARTISTS = "artists";
export const ABOUT = "about";
/** Top-level wall segments that are pages, never a piece's slug. */
export const RESERVED = new Set(["inbox", ARTISTS, ABOUT]);
export const artistPath = (slug: string) => `${WALL_PATH}/${ARTISTS}/${slug}`;

export const FORMATS = ["cover", "spread", "diagram", "illustration", "rendering", "poster", "chart", "book", "photograph", "object"] as const;
export type Format = (typeof FORMATS)[number];

export const COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "brown", "cream", "black", "white", "grey"] as const;
export type ColorName = (typeof COLORS)[number];

export type Maker = { name: string; role?: string };

/** A fact only some pieces have, such as a photograph's technique. */
export type Detail = { label: string; value: string };

/** Widths are ascending; a file is `${base}-${width}.webp`. */
export type DesignImage = { base: string; widths: number[]; width: number; height: number; color: string };

export type Design = {
  slug: string;
  title: string;
  makers: Maker[];
  publication: string | null;
  issue: string | null;
  series: string | null;
  competition: string | null;
  /** As the competition names it: "1st Place", "Honorable Mention". */
  award: string | null;
  year: number | null;
  circa: boolean;
  format: Format | null;
  subject: string | null;
  /** What it looks like, for search and screen readers. Never printed on the card. */
  description: string | null;
  note: string | null;
  tags: string[];
  details: Detail[];
  /** Species and genus names in the piece's words, which are set in italics. The words themselves stay plain. */
  latin: string[];
  credit: string | null;
  sourceUrl: string | null;
  /** What the source page says about it, in its words. Always shown with its credit. */
  sourceText: string | null;
  palette: string[];
  image: DesignImage;
  /** The animation the wall plays when the piece is open; the image is a still from it. */
  video: string | null;
};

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
  video: r.video_url,
});

/** What the wall needs to draw a piece and place it. The rest of the record follows separately. */
export type Piece = Pick<Design, "slug" | "title" | "year" | "circa" | "image" | "subject" | "series"> & {
  /** Absent when the piece doesn't move. */
  video?: string;
  maker: string;
  ground: ColorName | null;
  /** Only those in the title. Absent when there are none. */
  latin?: string[];
  /** On a cover in a series: which issue it is. Such a series goes in issue order and keeps every cover on the wall. */
  issue?: string;
  /** Set when a tile can show any piece of its series: which tile of the series it is. */
  stack?: string;
  /** The piece such a tile starts out with, which the wall is planned around. */
  stand?: Piece;
  /** Set when that tile is a stack: the size of the series, and the whole of it in order. */
  count?: number;
  members?: Piece[];
};

/** What finding a piece and naming its makers take, beyond its tile. */
export type Facts = Pick<Design, "slug" | "makers" | "publication" | "issue" | "competition" | "award" | "format"> & { colors: ColorName[] };

export const toFacts = (d: Design): Facts => ({
  slug: d.slug,
  makers: d.makers,
  publication: d.publication,
  issue: d.issue,
  competition: d.competition,
  award: d.award,
  format: d.format,
  colors: [...new Set(d.palette.map(colorName))],
});

const latinIn = (d: Design) => d.latin.filter((n) => d.title.includes(n));

export const toPiece = (d: Design): Piece => ({
  slug: d.slug,
  title: d.title,
  year: d.year,
  circa: d.circa,
  image: d.image,
  subject: d.subject,
  series: d.series,
  maker: d.makers[0]?.name ?? d.publication ?? "",
  ground: d.palette[0] ? colorName(d.palette[0]) : null,
  ...(latinIn(d).length ? { latin: latinIn(d) } : {}),
  ...(d.video ? { video: d.video } : {}),
  ...(d.series && d.format === "cover" ? { issue: d.issue ?? d.title } : {}),
});

/** A record with only what the wall knows, for a card opened before the rest has arrived. */
export const outline = (p: Piece, f?: Facts): Design => ({
  slug: p.slug, title: p.title, year: p.year, circa: p.circa, image: p.image, subject: p.subject, series: p.series,
  makers: f?.makers ?? [], publication: f?.publication ?? null, issue: f?.issue ?? null, competition: f?.competition ?? null,
  award: f?.award ?? null, format: f?.format ?? null, description: null, note: null, tags: [],
  details: [], latin: p.latin ?? [], credit: null,
  sourceUrl: null, sourceText: null, palette: [], video: p.video ?? null,
});

export const formatYear = (d: Pick<Design, "year" | "circa">) => (d.year == null ? "" : `${d.circa ? "c. " : ""}${d.year}`);

/** The competition and its year, which together find every piece from that round. */
export const roundOf = (d: Pick<Design, "competition" | "year">) => (d.competition ? [d.competition, d.year].filter(Boolean).join(" ") : null);

/** Numbered places first, in order; then honorable mentions; then the rest. */
export const awardRank = (award: string | null) => {
  const place = parseInt(award ?? "", 10);
  return place || (/^honou?rable/i.test(award ?? "") ? 1000 : award ? 1001 : 1002);
};

export const decadeOf = (year: number | null) => (year == null ? null : `${Math.floor(year / 10) * 10}s`);

/** File pixels per screen pixel for a tile at rest. Past two, a file twice the size barely looks sharper that small. */
export const restingSharpness = () => (typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio));

/** The smallest file at least `px` wide, or the largest there is. */
export function widthFor(image: DesignImage, px: number) {
  return image.widths.find((w) => w >= px) ?? image.widths[image.widths.length - 1];
}

export const srcAt = (image: DesignImage, width: number) => `${image.base}-${width}.webp`;

export function colorName(hex: string): ColorName {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const chroma = max - min;
  const hue = chroma === 0 ? 0 : 60 * (max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4);
  if (l < 0.14 || (l < 0.2 && chroma < 0.12)) return "black";
  if (chroma < 0.07) return l > 0.9 ? "white" : "grey";
  if (l > 0.78 && chroma < 0.3 && hue >= 15 && hue < 75) return "cream";
  if (hue >= 15 && hue < 48 && (l < 0.4 || chroma < 0.3)) return "brown";
  if (hue < 15 || hue >= 345) return l > 0.72 ? "pink" : "red";
  if (hue < 42) return "orange";
  if (hue < 68) return "yellow";
  if (hue < 160) return "green";
  if (hue < 192) return "teal";
  if (hue < 250) return "blue";
  if (hue < 292) return "purple";
  return "pink";
}
