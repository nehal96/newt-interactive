import { SITE_URL } from "./links";
import type { Motif } from "./motifs";

export type PieceKind = "essay" | "series" | "block" | "note" | "campaign";

export interface SeriesPart {
  href: string;
  /** The list's own short label, not the piece's own title. */
  title: string;
  published: string;
  section?: string;
}

interface PieceFields {
  href: string;
  kind: PieceKind;
  title: string;
  subtitle: string;
  /** Set once a piece owns its own SEO through this file. */
  description?: string;
  keywords?: string;
  published: string;
  updated?: string;
  /** Only for a piece whose card isn't at /images/og/<art>.png. */
  ogImage?: string;
  /** A landing page is a website; a piece that reads as one is an article. */
  ogType?: "article" | "website";
  /** Title hover colour, as a hex — a class here is outside Tailwind's globs. */
  accent?: string;
  /** At most one piece sets this. */
  featured?: boolean;
  archived?: boolean;
  /** In reading order — the index numbers them by position. */
  parts?: SeriesPart[];
  series?: { name: string; href: string };
  subtitleNode?: React.ReactNode;
}

/** `art` wins if both are set. With neither, the homepage has no image to draw. */
type PieceImage =
  { art: Motif; cover?: string } | { art?: never; cover: string };

export type PieceInput = PieceFields & PieceImage;

export type Piece = PieceInput & {
  url: string;
  ogImage: string;
};

/**
 * `url` and `ogImage` are derived, never written: a canonical typed by hand
 * drifts onto the apex, which 308s, and an og path typed by hand outlives the
 * motif it names.
 */
export function definePiece(input: PieceInput): Piece {
  const ogImage =
    input.ogImage ??
    (input.art
      ? `${SITE_URL}/images/og/${input.art}.png`
      : `${SITE_URL}${input.cover}`);

  return { ...input, url: `${SITE_URL}${input.href}`, ogImage };
}

interface PartPage {
  title: string;
  subtitle: string;
  description: string;
  keywords: string;
  updated?: string;
}

/**
 * A series part's page metadata. Its address, date, og card and series link
 * come from the series' `meta.ts`, so a part that isn't listed there fails the
 * build instead of falling out of the index.
 */
export function definePart(series: Piece, href: string, page: PartPage) {
  const part = series.parts?.find((p) => p.href === href);
  if (!part)
    throw new Error(`${href} is not listed in ${series.href}'s parts.`);

  return {
    ...page,
    url: `${SITE_URL}${href}`,
    ogImage: series.ogImage,
    published: part.published,
    series: { name: series.title, href: series.href },
  };
}
