import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GetStaticPaths, GetStaticProps } from "next";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { FiMinus, FiPlus } from "react-icons/fi";
import { useMediaQuery } from "@hooks";
import { SeoHead } from "@ui/article";
import { SITE_URL } from "@lib/links";
import { cn } from "@lib/utils";
import { wallDesigns } from "@lib/designs/db";
import { COLORS, type Design, FORMATS, type Piece, WALL_PATH, outline, srcAt, toDesign, toPiece, widthFor } from "@lib/designs/design";
import { spread } from "@lib/designs/spread";
import { versionOf } from "@lib/designs/version";
import { type Filters, NO_FILTERS, buildIndex, facets, isFiltered, search } from "@lib/designs/search";
import { Panel } from "./wall/Panel";
import { SearchBar } from "./wall/SearchBar";
import { Wall, type WallHandle } from "./wall/Wall";
import { layoutFor } from "./wall/layout";
import { arrange, bringToFront, seriesOf } from "./wall/series";
import { useDetails } from "./wall/use-details";

const metadata = {
  title: "Design in Biology",
  description: "Covers, diagrams, renderings and other design from biology.",
  url: `${SITE_URL}${WALL_PATH}`,
  ogImage: `${SITE_URL}/logo-banner.png`,
  ogType: "website" as const,
};

const FLOAT = "bg-paper/90 shadow-[0_0_0_1px_rgba(26,24,37,.06),0_8px_24px_-10px_rgba(26,24,37,.3)] backdrop-blur-xl";
const WIDE = { col: 240, gapX: 32, gapY: 44 };
const NARROW = { col: 158, gapX: 16, gapY: 18 };

type Props = {
  pieces: Piece[];
  /** Names the collection these pieces came from, so the matching details can be cached for good. */
  version: string;
  /** The piece this page's link is for, in full. */
  linked: Design | null;
};

const NO_OPTIONS: ReturnType<typeof facets> = { formats: new Set(), decades: [], colors: new Set() };

export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: "blocking" });

// An edit refreshes the site it was made on at once. Other deployments share the data but only catch up after this long.
// TODO: raise to 3600 once the first batch of pieces is in.
const REFRESH_SECONDS = 60;

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
  const path = (params?.slug as string[] | undefined) ?? [];
  const designs = (await wallDesigns()).map(toDesign);
  const linked = designs.find((d) => d.slug === path[0]) ?? null;
  if (path.length > 1 || (path[0] && !linked)) return { notFound: true, revalidate: REFRESH_SECONDS };
  return { props: { pieces: spread(designs.map(toPiece)), version: versionOf(designs), linked }, revalidate: REFRESH_SECONDS };
};

const one = <T extends string>(v: unknown, allowed: readonly T[]) => (allowed.includes(v as T) ? (v as T) : null);

const filtersFrom = (p: URLSearchParams): Filters => ({
  q: p.get("q") ?? "",
  format: one(p.get("format"), FORMATS),
  decade: /^\d{3}0s$/.test(p.get("decade") ?? "") ? p.get("decade") : null,
  color: one(p.get("color"), COLORS),
});

function urlFor(slug: string | null, f: Filters) {
  const p = new URLSearchParams();
  for (const k of ["q", "format", "decade", "color"] as const) if (f[k]?.trim()) p.set(k, f[k]!.trim());
  const query = p.toString();
  return `${WALL_PATH}${slug ? `/${slug}` : ""}${query ? `?${query}` : ""}`;
}

export default function DesignInBiology({ pieces, version, linked }: Props) {
  const router = useRouter();
  const wide = useMediaQuery("(min-width: 768px)");
  const [width, setWidth] = useState(0);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [byKeyboard, setByKeyboard] = useState(false);
  const [searching, setSearching] = useState(false);
  const card = useRef<HTMLElement>(null);
  const wall = useRef<WallHandle>(null);
  const input = useRef<HTMLInputElement>(null);

  const { details, designs, settled } = useDetails(pieces, version);
  const members = useMemo(() => seriesOf(pieces), [pieces]);
  const slug = router.isReady ? ((router.query.slug as string[] | undefined)?.[0] ?? null) : (linked?.slug ?? null);
  const selected = useMemo(() => {
    const piece = pieces.find((p) => p.slug === slug);
    return piece ? (details?.get(piece.slug) ?? (linked?.slug === piece.slug ? linked : outline(piece))) : null;
  }, [pieces, details, linked, slug]);
  // The piece last opened in each series stays in front of its stack for the rest of the visit. It takes the front as
  // soon as it opens, so the wall reshapes around it in the same render the camera moves to it.
  const [fronts, setFronts] = useState<ReadonlyMap<string, Piece>>(new Map());
  // The tile a piece is to open in, also when it was opened from a link: picking another piece of its series changes
  // that tile, not another. It names the piece because the URL, and so `selected`, catches up a render later, and until
  // then the tile must not take the piece that is being left.
  const [opening, setOpening] = useState<{ slug: string; stack: string } | null>(null);
  const { fronts: front, stack: holder } = useMemo(
    () => (selected ? bringToFront(selected, members, fronts, opening?.slug === selected.slug ? opening.stack : null) : { fronts, stack: null }),
    [fronts, selected, members, opening],
  );
  useEffect(() => {
    if (front !== fronts) setFronts(front);
  }, [front, fronts]);
  const held = selected?.slug;
  useEffect(() => {
    if (holder && held) setOpening({ slug: held, stack: holder });
  }, [holder, held]);
  const onWall = useMemo(() => arrange(pieces, members, front), [pieces, members, front]);

  const index = useMemo(() => designs && buildIndex(designs), [designs]);
  const options = useMemo(() => (index ? facets(index) : NO_OPTIONS), [index]);
  const filtered = isFiltered(filters);
  const found = useMemo(() => (index && filtered ? search(index, filters) : null), [index, filters, filtered]);

  // Two queries with the same results share a layout, so typing a word out doesn't reshuffle the wall at each letter.
  const results = useMemo(() => {
    if (!found) return onWall;
    const bySlug = new Map(pieces.map((p) => [p.slug, p]));
    return found.designs.map((d) => bySlug.get(d.slug)!);
  }, [found, pieces, onWall]);
  const resultKey = results.map((d) => d.slug).join("|");
  // The same tiles in the same order, whichever piece of each stack is in front: a change within it is a reshape.
  const group = `${found ? "found" : "wall"}|${results.map((d) => (d.stack ? `stack:${d.stack}` : d.slug)).join("|")}`;
  // A link to a search waits for the details instead of flashing the whole wall first.
  const started = useRef(false);
  const hold = filtered && !found && !settled && !started.current;
  const layout = useMemo(
    () => (width && !hold ? layoutFor(results, wide ? WIDE : NARROW, width, Boolean(found)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resultKey stands in for results
    [resultKey, wide, width, hold, Boolean(found)],
  );
  if (layout) started.current = true;

  useEffect(() => {
    const measure = () => setWidth(document.documentElement.clientWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const written = useRef<string>();
  const go = useCallback(
    (url: string, how: "push" | "replace") => {
      if (url === router.asPath) return;
      written.current = url;
      router[how](url, undefined, { shallow: true, scroll: false });
    },
    [router],
  );

  // A shared link, or back and forward, sets the filters; our own writes don't loop back.
  useEffect(() => {
    if (!router.isReady || router.asPath === written.current) return;
    written.current = router.asPath;
    const next = filtersFrom(new URLSearchParams(router.asPath.split("?")[1] ?? ""));
    setFilters((f) => (urlFor(null, f) === urlFor(null, next) ? f : next));
  }, [router.isReady, router.asPath]);

  const settle = useRef<ReturnType<typeof setTimeout>>();
  const change = useCallback(
    (f: Filters) => {
      // Only arriving at results, leaving them, or pressing a filter animates. Each further letter swaps at once.
      if (f.q === filters.q || !f.q.trim() || !filters.q.trim()) wall.current?.snapshot();
      setFilters(f);
      clearTimeout(settle.current);
      // Searching is about the wall, so it puts an open piece back.
      if (slug) go(urlFor(null, f), "push");
      else settle.current = setTimeout(() => go(urlFor(null, f), "replace"), 300);
    },
    [go, slug, filters.q],
  );

  const open = useCallback(
    (d: Piece, keyboard: boolean) => {
      clearTimeout(settle.current);
      setOpening((o) => (d.stack ? { slug: d.slug, stack: d.stack } : o && { ...o, slug: d.slug }));
      setByKeyboard(keyboard);
      // Moving between pieces replaces, so Back always returns to the wall.
      go(urlFor(d.slug, filters), slug ? "replace" : "push");
    },
    [go, filters, slug],
  );

  const close = useCallback(() => {
    if (!slug) return;
    clearTimeout(settle.current);
    go(urlFor(null, filters), "push");
  }, [go, filters, slug]);

  const searchFor = useCallback((q: string) => change({ ...NO_FILTERS, q }), [change]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select");
      if (e.key === "Escape") slug ? close() : filtered && change(NO_FILTERS);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [slug, close, change, filtered]);

  const series = useMemo(() => {
    const list = selected?.series ? members.get(selected.series) : undefined;
    return list ? { name: selected!.series!, at: list.findIndex((p) => p.slug === selected!.slug), members: list } : null;
  }, [selected, members]);
  const pick = useCallback((p: Piece) => open(p, false), [open]);

  const notice = !found || (results.length > 0 && !found.closest) ? null : results.length ? "Nothing matches all of that. These are the closest." : "Nothing matches.";

  return (
    <>
      <SeoHead
        metadata={
          selected
            ? {
                ...metadata,
                title: `${selected.title} / ${metadata.title}`,
                description: selected.description ?? metadata.description,
                url: `${metadata.url}/${selected.slug}`,
                ogImage: srcAt(selected.image, widthFor(selected.image, 1280)),
              }
            : metadata
        }
      />
      <Head>
        <meta name="robots" content="noindex" />
        <meta key="theme-color" name="theme-color" content="#FBFAF7" />
      </Head>
      <main className="fixed inset-0 overflow-hidden overscroll-none">
        {/* Before the wall: refs attach in tree order, and the wall measures this card to fit a piece beside it. */}
        <Panel design={selected} card={card} focus={byKeyboard} onClose={close} onSearch={searchFor} series={series} onPick={pick} />
        {pieces.length === 0 ? (
          <p className="grid h-full place-items-center font-ui text-ink-500">Nothing on the wall yet.</p>
        ) : (
          layout && (
            <Wall
              ref={wall}
              layout={layout}
              selected={selected?.slug ?? null}
              group={group}
              card={card}
              step={wide ? WIDE.col + WIDE.gapX : NARROW.col + NARROW.gapX}
              onOpen={open}
              onDismiss={close}
            />
          )
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3 md:p-4">
          <header
            className={cn(
              FLOAT,
              "pointer-events-auto flex h-11 items-center gap-2.5 rounded-full px-5 transition-[opacity,visibility] duration-200 ease-out",
              (searching || filtered) && "max-md:invisible max-md:opacity-0",
            )}
          >
            <Link href="/" aria-label="Newt Interactive" className="font-logo text-xl leading-none text-ink-900">
              newt
            </Link>
            <span aria-hidden className="h-4 w-px bg-ink-200" />
            <h1 className="whitespace-nowrap font-title text-base leading-none text-ink-900">{metadata.title}</h1>
          </header>
          <SearchBar
            ref={input}
            className={FLOAT}
            filters={filters}
            options={options}
            count={found ? results.length : null}
            expanded={searching}
            foldable={!wide}
            onExpand={setSearching}
            onChange={change}
          />
        </div>

        <p role="status" className="pointer-events-none absolute inset-x-0 top-[4.5rem] z-10 text-center font-ui text-sm">
          {notice && <span className={cn(FLOAT, "inline-block rounded-full px-4 py-2 text-ink-700")}>{notice}</span>}
        </p>

        <div className={cn(FLOAT, "absolute bottom-4 left-4 z-20 hidden rounded-full text-ink-700 [@media(hover:hover)]:flex", selected && "max-md:!hidden")}>
          <button aria-label="Zoom out" onClick={() => wall.current?.zoomBy(1 / 1.4)} className="grid h-10 w-10 place-items-center transition-transform duration-150 ease-out hover:text-ink-900 active:scale-95">
            <FiMinus aria-hidden size={15} />
          </button>
          <button aria-label="Zoom in" onClick={() => wall.current?.zoomBy(1.4)} className="grid h-10 w-10 place-items-center transition-transform duration-150 ease-out hover:text-ink-900 active:scale-95">
            <FiPlus aria-hidden size={15} />
          </button>
        </div>
      </main>
    </>
  );
}
