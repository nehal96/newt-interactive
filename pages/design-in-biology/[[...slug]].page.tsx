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
import { lightWall, wallDesign } from "@lib/designs/wall";
import { getArtistInfo } from "@lib/designs/artist-info";
import { type Artist, type ArtistInfo, artistsOf } from "@lib/designs/artists";
import { ABOUT, ARTISTS, COLORS, type Design, type DesignImage, FORMATS, type Piece, WALL_PATH, artistPath, outline, srcAt, toDesign, toPiece, widthFor } from "@lib/designs/design";
import { spread } from "@lib/designs/spread";
import { type Filters, NO_FILTERS, buildIndex, facets, isFiltered, search } from "@lib/designs/search";
import { Panel, type View } from "./wall/Panel";
import { SearchBar } from "./wall/SearchBar";
import { Wall, type WallHandle } from "./wall/Wall";
import { METRICS, isBounded, layoutFor } from "@lib/designs/layout";
import { takeArrival } from "@lib/designs/handoff";
import { arrange, bringToFront, seriesOf } from "@lib/designs/series";
import { fetchRecord, useFacts, useRecord, useWords } from "./wall/use-details";
import { type Pieces, usePieces } from "./wall/use-pieces";
import { ScopeButton, WallLens, useScope } from "./wall/Scope";
import { WallLink, FLOAT } from "./Card";

const metadata = {
  title: "Design in Biology",
  description: "Covers, diagrams, renderings and other design from biology.",
  url: `${SITE_URL}${WALL_PATH}`,
  ogImage: `${SITE_URL}/images/og/design-in-biology.jpg`,
  ogType: "website" as const,
};

const PAGE_LINK = "font-ui text-sm leading-none text-ink-600 transition-colors duration-150 hover:text-ink-900";

function metaFor(selected: Design | null, artist: Artist | null, info: ArtistInfo | null, list: boolean, about: boolean, image: DesignImage | undefined) {
  if (selected)
    return {
      ...metadata,
      title: `${selected.title} / ${metadata.title}`,
      description: selected.description ?? metadata.description,
      url: `${metadata.url}/${selected.slug}`,
      ogImage: srcAt(selected.image, widthFor(selected.image, 1280)),
    };
  if (artist) {
    const count = artist.slugs.length;
    return {
      ...metadata,
      title: `${artist.name} / ${metadata.title}`,
      description: info?.about ?? `${count} ${count === 1 ? "piece" : "pieces"} by ${artist.name} on the Design in Biology wall.`,
      url: `${SITE_URL}${artistPath(artist.slug)}`,
      ...(image ? { ogImage: srcAt(image, widthFor(image, 1280)) } : {}),
    };
  }
  if (list) return { ...metadata, title: `Artists / ${metadata.title}`, url: `${metadata.url}/${ARTISTS}` };
  if (about) return { ...metadata, title: `About / ${metadata.title}`, url: `${metadata.url}/${ABOUT}` };
  return metadata;
}

const { wide: WIDE, narrow: NARROW } = METRICS;
// The card's width and its margins, which an artist's grid leaves free.
const CARD_ROOM = 360 + 16 + 32;

type Props = {
  /** Null on a piece's or an artist's own link, which fetches them. */
  wall: Pieces | null;
  /** The piece this page's link is for, in full. */
  linked: Design | null;
  /** The artist this page's link is for. */
  linkedArtist: { artist: Artist; info: ArtistInfo | null; image: DesignImage | null } | null;
  /** On the list of artists' and the about card's own links: everyone, so the names are in the page before the details arrive. */
  linkedList: Artist[] | null;
  /** The path this page was built for, which stands in for the router's until it is ready. */
  at: string[];
};

const LOOK_MS = 80;

type Page = typeof ARTISTS | typeof ABOUT;

const NO_OPTIONS: ReturnType<typeof facets> = { formats: new Set(), decades: [], colors: new Set() };

export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: "blocking" });

// An edit refreshes the wall, its lists, and that piece's and its makers' pages at once. Every other piece's page, and other
// deployments sharing the data, catch up after this long.
const REFRESH_SECONDS = 3600;

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
  const path = (params?.slug as string[] | undefined) ?? [];
  const { designs, version } = await lightWall();
  const missing = { notFound: true, revalidate: REFRESH_SECONDS } as const;
  const base = { wall: null, linked: null, linkedArtist: null, linkedList: null, at: path };
  // There is one of these pages per piece and per artist, so they leave the tiles out: a page holding them is rewritten
  // whenever anything on the wall changes.
  const whole = () => ({ ...base, wall: { pieces: spread(designs.map(toPiece)), version } });
  if (path[0] === ABOUT) return path.length > 1 ? missing : { props: { ...whole(), linkedList: [...artistsOf(designs).values()] }, revalidate: REFRESH_SECONDS };
  if (path[0] === ARTISTS) {
    if (path.length > 2) return missing;
    const artists = artistsOf(designs);
    if (!path[1]) return { props: { ...whole(), linkedList: [...artists.values()] }, revalidate: REFRESH_SECONDS };
    const artist = artists.get(path[1]);
    if (!artist) return missing;
    const image = designs.find((d) => d.slug === artist.slugs[0])?.image ?? null;
    return { props: { ...base, linkedArtist: { artist, info: await getArtistInfo(artist.slug), image } }, revalidate: REFRESH_SECONDS };
  }
  if (path.length > 1 || (path[0] && !designs.some((d) => d.slug === path[0]))) return missing;
  const linked = path[0] ? await wallDesign(path[0]) : null;
  if (path[0] && !linked) return missing;
  return { props: { ...(path[0] ? base : whole()), linked }, revalidate: REFRESH_SECONDS };
};

const one = <T extends string>(v: unknown, allowed: readonly T[]) => (allowed.includes(v as T) ? (v as T) : null);

const filtersFrom = (p: URLSearchParams): Filters => ({
  q: p.get("q") ?? "",
  format: one(p.get("format"), FORMATS),
  decade: /^\d{3}0s$/.test(p.get("decade") ?? "") ? p.get("decade") : null,
  color: one(p.get("color"), COLORS),
});

/** `by` is the artist whose pieces the wall is showing; `page` opens the list of artists or the about card. */
function urlFor(slug: string | null, f: Filters, by: string | null = null, page: Page | null = null) {
  const p = new URLSearchParams();
  for (const k of ["q", "format", "decade", "color"] as const) if (f[k]?.trim()) p.set(k, f[k]!.trim());
  if (slug && by) p.set("by", by);
  const query = p.toString();
  const path = slug ? `/${slug}` : by ? `/${ARTISTS}/${by}` : page ? `/${page}` : "";
  return `${WALL_PATH}${path}${query ? `?${query}` : ""}`;
}

let artistInfo: Promise<ArtistInfo[]> | undefined;

/** What we hold about each artist, fetched once per visit. */
function useArtistInfo(seed: ArtistInfo | null) {
  const [got, setGot] = useState<ReadonlyMap<string, ArtistInfo>>(() => new Map(seed ? [[seed.slug, seed]] : []));
  useEffect(() => {
    let live = true;
    artistInfo ??= fetch("/api/designs/artists", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .catch(() => {
        artistInfo = undefined;
        return [];
      });
    artistInfo.then((rows) => live && rows.length && setGot(new Map(rows.map((r) => [r.slug, r]))));
    return () => {
      live = false;
    };
  }, []);
  return got;
}

export default function DesignInBiology({ wall: seed, linked, linkedArtist, linkedList, at }: Props) {
  const router = useRouter();
  // Opened from the homepage's window: the first render already draws the wall it showed, with no blank frame between.
  const [arrival] = useState(takeArrival);
  const wide = useMediaQuery("(min-width: 768px)", arrival?.wide);
  const [width, setWidth] = useState(() => (arrival ? document.documentElement.clientWidth : 0));
  const [filters, setFilters] = useState(NO_FILTERS);
  const [byKeyboard, setByKeyboard] = useState(false);
  const [searching, setSearching] = useState(false);
  const card = useRef<HTMLElement>(null);
  const wall = useRef<WallHandle>(null);
  const input = useRef<HTMLInputElement>(null);

  const { pieces, version, loading, failed } = usePieces(seed);
  const { facts, listed, settled: factsSettled } = useFacts(pieces, version);
  const members = useMemo(() => seriesOf(pieces), [pieces]);
  const path = router.isReady ? ((router.query.slug as string[] | undefined) ?? []) : at;
  const onArtists = path[0] === ARTISTS;
  const aboutOpen = path[0] === ABOUT;
  const slug = onArtists || aboutOpen ? null : (path[0] ?? null);
  const by = onArtists ? (path[1] ?? null) : router.isReady && slug && typeof router.query.by === "string" ? router.query.by : null;
  const listOpen = (onArtists && !path[1]) || aboutOpen;
  const own = slug && linked?.slug === slug ? linked : null;
  const piece = useMemo(() => pieces.find((p) => p.slug === slug) ?? null, [pieces, slug]);
  const { record, failed: unread } = useRecord(own ? null : (piece?.slug ?? null), version);
  const full = own ?? record;
  const selected = useMemo(() => full ?? (piece && outline(piece, facts?.get(piece.slug))), [full, piece, facts]);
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

  const info = useArtistInfo(linkedArtist?.info ?? null);
  const artists = useMemo(() => {
    if (listed) return artistsOf(listed);
    const seed = new Map<string, Artist>();
    if (linkedArtist) seed.set(linkedArtist.artist.slug, linkedArtist.artist);
    for (const a of linkedList ?? []) seed.set(a.slug, a);
    return seed;
  }, [listed, linkedArtist, linkedList]);
  const artist = by ? (artists.get(by) ?? null) : null;
  const view = useMemo<View | null>(() => {
    if (artist && !slug) return { kind: "artist", artist, info: info.get(artist.slug) ?? null };
    if (aboutOpen) return { kind: "about", count: pieces.length, artists: artists.size };
    if (listOpen && artists.size) return { kind: "artists", artists: [...artists.values()], info };
    return null;
  }, [artist, slug, listOpen, aboutOpen, artists, info, pieces.length]);

  const asking = Boolean(filters.q.trim());
  const words = useWords(version, searching || asking, () => asking && wall.current?.snapshot());
  const index = useMemo(() => listed && buildIndex(listed, (d) => words.data?.[d.slug]), [listed, words.data]);
  // Results wait for the words: found without them, they would change a moment later.
  const ready = !asking || words.settled;
  const settled = factsSettled && ready;
  const options = useMemo(() => (index ? facets(index) : NO_OPTIONS), [index]);
  const filtered = isFiltered(filters);
  const found = useMemo(() => (index && filtered && ready ? search(index, filters) : null), [index, filters, filtered, ready]);

  // Two queries with the same results share a layout, so typing a word out doesn't reshuffle the wall at each letter.
  const results = useMemo(() => {
    const bySlug = new Map(pieces.map((p) => [p.slug, p]));
    if (artist) return artist.slugs.flatMap((s) => bySlug.get(s) ?? []);
    if (!found) return onWall;
    return found.designs.map((d) => bySlug.get(d.slug)!);
  }, [found, pieces, onWall, artist]);
  const grid = Boolean(found || artist);
  const resultKey = results.map((d) => d.slug).join("|");
  // The same tiles in the same order, whichever piece of each stack is in front: a change within it is a reshape.
  const group = `${wide ? "wide" : "narrow"}|${artist ? `by:${artist.slug}` : found ? "found" : "wall"}|${results.map((d) => (d.stack ? `stack:${d.stack}` : d.slug)).join("|")}`;
  // An artist's card stays open beside their pieces, so on a wide screen they fill only the room left of it.
  const aside = Boolean(artist);
  // A link to a search waits for the details instead of flashing the whole wall first.
  const started = useRef(false);
  const hold = loading || (((filtered && !found) || (by && !artist)) && !settled && !started.current);
  const measured = width > 0;
  // Only a bounded layout reads the width: rebuilding the endless wall on every resize would animate every tile.
  const fitTo = isBounded(results.length, grid) ? (aside && wide ? width - CARD_ROOM : width) : 0;
  const layout = useMemo(
    () => (measured && !hold ? layoutFor(results, wide ? WIDE : NARROW, fitTo, grid) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resultKey stands in for results
    [resultKey, wide, measured, fitTo, hold, grid],
  );
  if (layout) started.current = true;
  const scope = useScope(wall, layout);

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
      // Searching is about the wall, so it puts an open piece back and leaves an artist's page.
      if (slug || by || listOpen) go(urlFor(null, f), "push");
      else settle.current = setTimeout(() => go(urlFor(null, f), "replace"), 300);
    },
    [go, slug, by, listOpen, filters.q],
  );

  const open = useCallback(
    (d: Piece, keyboard: boolean) => {
      clearTimeout(settle.current);
      setOpening((o) => (d.stack ? { slug: d.slug, stack: d.stack } : o && { ...o, slug: d.slug }));
      setByKeyboard(keyboard);
      // Moving between pieces replaces, so Back always returns to the wall.
      go(urlFor(d.slug, filters, by), slug ? "replace" : "push");
    },
    [go, filters, slug, by],
  );

  // A piece opened from an artist's page closes back to it; their page closes to the wall.
  const close = useCallback(() => {
    if (!slug && !by && !listOpen) return;
    clearTimeout(settle.current);
    go(urlFor(null, filters, slug ? by : null), "push");
  }, [go, filters, slug, by, listOpen]);

  // The artist opened from the list of artists, who gets a way back to it. Kept while their pieces are opened and closed.
  const [fromList, setFromList] = useState<string | null>(null);
  const listing = onArtists && !path[1];
  useEffect(() => {
    if (!by) setFromList(null);
  }, [by]);
  const openArtist = useCallback(
    (a: string) => {
      clearTimeout(settle.current);
      if (filtered) setFilters(NO_FILTERS);
      setFromList(listing ? a : null);
      go(urlFor(null, NO_FILTERS, a), "push");
    },
    [go, filtered, listing],
  );
  const openList = useCallback(() => go(urlFor(null, NO_FILTERS, null, ARTISTS), "push"), [go]);
  const openAbout = useCallback(() => go(urlFor(null, NO_FILTERS, null, ABOUT), "push"), [go]);

  const searchFor = useCallback((q: string) => change({ ...NO_FILTERS, q }), [change]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select");
      if (e.key === "Escape") slug || by || listOpen ? close() : filtered && change(NO_FILTERS);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [slug, by, listOpen, close, change, filtered]);

  const series = useMemo(() => {
    const list = selected?.series ? members.get(selected.series) : undefined;
    return list ? { name: selected!.series!, at: list.findIndex((p) => p.slug === selected!.slug), members: list } : null;
  }, [selected, members]);
  const pick = useCallback((p: Piece) => open(p, false), [open]);
  // Someone resting on a piece has its record by the time they click. One only passed over isn't fetched.
  const looking = useRef<ReturnType<typeof setTimeout>>();
  const look = useCallback(
    (s: string) => {
      clearTimeout(looking.current);
      if (version) looking.current = setTimeout(() => fetchRecord(s, version).catch(() => {}), LOOK_MS);
    },
    [version],
  );

  const notice = !found || (results.length > 0 && !found.closest) ? null : results.length ? "Nothing matches all of that. These are the closest." : "Nothing matches.";

  return (
    <>
      <SeoHead metadata={metaFor(selected, artist, info.get(artist?.slug ?? "") ?? null, onArtists && !artist, aboutOpen, pieces.find((p) => p.slug === artist?.slugs[0])?.image ?? (artist?.slug === linkedArtist?.artist.slug ? (linkedArtist?.image ?? undefined) : undefined))} />
      <Head>
        <meta key="theme-color" name="theme-color" content="#FBFAF7" />
      </Head>
      <main className="fixed inset-0 overflow-hidden overscroll-none">
        {/* Before the wall: refs attach in tree order, and the wall measures this card to fit a piece beside it. */}
        <Panel
          design={selected}
          complete={Boolean(full) || unread}
          view={view}
          card={card}
          focus={byKeyboard}
          onClose={close}
          onSearch={searchFor}
          onArtist={openArtist}
          onList={openList}
          onBack={artist && fromList === artist.slug ? openList : undefined}
          series={series}
          onPick={pick}
          onLook={look}
        />
        {pieces.length === 0 && !loading ? (
          <p className="grid h-full place-items-center font-ui text-ink-500">{failed ? "The wall didn’t load. Reload to try again." : "Nothing on the wall yet."}</p>
        ) : (
          layout && (
            <Wall
              ref={wall}
              layout={layout}
              selected={selected?.slug ?? null}
              group={group}
              card={card}
              aside={aside}
              step={wide ? WIDE.col + WIDE.gapX : NARROW.col + NARROW.gapX}
              start={arrival}
              onOpen={open}
              onDismiss={close}
              onLook={look}
            />
          )
        )}

        <WallLens scope={scope} wide={wide} />

        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3 md:p-4",
            arrival && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300",
          )}
        >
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
            <span aria-hidden className="h-4 w-px bg-ink-200 max-md:hidden" />
            <WallLink href={`${WALL_PATH}/${ARTISTS}`} onGo={openList} className={cn(PAGE_LINK, "max-md:hidden", onArtists && !artist && "text-ink-900")}>
              Artists
            </WallLink>
            <WallLink href={`${WALL_PATH}/${ABOUT}`} onGo={openAbout} className={cn(PAGE_LINK, "ml-1 max-md:hidden", aboutOpen && "text-ink-900")}>
              About
            </WallLink>
          </header>
          <div className="flex items-start gap-2">
          {wide && <ScopeButton scope={scope} className={FLOAT} />}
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
        </div>

        <p role="status" className="pointer-events-none absolute inset-x-0 top-[4.5rem] z-10 text-center font-ui text-sm">
          {notice && <span className={cn(FLOAT, "inline-block rounded-full px-4 py-2 text-ink-700")}>{notice}</span>}
        </p>

        {!slug && !view && (
          <nav className={cn(FLOAT, "absolute bottom-4 left-4 z-20 flex h-11 items-center gap-4 rounded-full px-5 md:hidden")}>
            <WallLink href={`${WALL_PATH}/${ARTISTS}`} onGo={openList} className={PAGE_LINK}>Artists</WallLink>
            <span aria-hidden className="h-4 w-px bg-ink-200" />
            <WallLink href={`${WALL_PATH}/${ABOUT}`} onGo={openAbout} className={PAGE_LINK}>About</WallLink>
          </nav>
        )}

        {!wide && <ScopeButton scope={scope} className={cn(FLOAT, "absolute bottom-4 right-4 z-20", selected && "hidden")} />}

        <div className={cn(FLOAT, "absolute bottom-4 left-4 z-20 hidden rounded-full text-ink-700 [@media(hover:hover)]:flex max-md:!hidden")}>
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
