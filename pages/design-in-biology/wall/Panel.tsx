import { type PointerEvent, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { FiChevronLeft, FiX } from "react-icons/fi";
import { cn } from "@lib/utils";
import { still } from "@lib/spring";
import { type Artist, type ArtistInfo, artistSlug } from "@lib/designs/artists";
import { type Design, type Piece, srcAt } from "@lib/designs/design";
import { Details, Heading, OUT, isSheet } from "../Card";
import { ArtistCard } from "./Artist";
import { ArtistList } from "./Artists";
import { AboutCard } from "./About";

/** What the card shows when no piece is open: one artist, or the list of them. */
export type View =
  | { kind: "artist"; artist: Artist; info: ArtistInfo | null }
  | { kind: "artists"; artists: Artist[]; info: ReadonlyMap<string, ArtistInfo> }
  | { kind: "about"; count: number; artists: number };

type Shown = { kind: "piece"; design: Design; complete: boolean } | View;

const keyOf = (s: Shown) => (s.kind === "piece" ? `piece:${s.design.slug}` : s.kind === "artist" ? `artist:${s.artist.slug}` : s.kind);
const labelOf = (s: Shown) => (s.kind === "piece" ? s.design.title : s.kind === "artist" ? s.artist.name : s.kind === "artists" ? "Artists" : "About");

const SHEET = "cubic-bezier(0.32, 0.72, 0, 1)";
const FLING_CLOSED = 0.5;

type Props = {
  design: Design | null;
  /** False while the piece's full record is on its way. */
  complete: boolean;
  /** Shown when no piece is open. */
  view: View | null;
  card: RefObject<HTMLElement | null>;
  /** Opened from the keyboard, so focus should follow. */
  focus: boolean;
  onClose: () => void;
  onSearch: (q: string) => void;
  onArtist: (slug: string) => void;
  onList: () => void;
  /** Set when an artist was opened from the list of artists: takes the reader back to it. */
  onBack?: () => void;
  /** The open piece's series, when it has one: its pieces in order, and where this one falls. */
  series: { name: string; at: number; members: Piece[] } | null;
  onPick: (piece: Piece) => void;
  /** A piece is being looked at, so it may be opened next. */
  onLook: (slug: string) => void;
};

type StripProps = { series: NonNullable<Props["series"]> } & Pick<Props, "onPick" | "onLook">;

/** Stays mounted while its series is open, so its scroll survives a pick. */
function Strip({ series, onPick, onLook }: StripProps) {
  const list = useRef<HTMLUListElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const ul = list.current;
    const li = ul?.children[series.at] as HTMLElement | undefined;
    if (!ul || !li) return;
    const pad = 6;
    const x = li.getBoundingClientRect().left - ul.getBoundingClientRect().left + ul.scrollLeft;
    const left = x - pad;
    const right = x + li.offsetWidth + pad - ul.clientWidth;
    const to = ul.scrollLeft > left ? left : ul.scrollLeft < right ? right : null;
    if (to !== null) ul.scrollTo({ left: to, behavior: placed.current && !still() ? "smooth" : "auto" });
    placed.current = true;
  }, [series.at]);
  return (
    <ul ref={list} className="-mx-1.5 mt-3 flex gap-1.5 overflow-x-auto p-1.5" aria-label={`${series.name}, ${series.members.length} pieces`}>
      {series.members.map((m, i) => (
        <li key={m.slug} className="shrink-0">
          <button
            onClick={() => onPick(m)}
            onPointerEnter={(e) => e.pointerType === "mouse" && onLook(m.slug)}
            aria-current={i === series.at}
            aria-label={m.title}
            className={cn(
              "block h-12 w-12 overflow-hidden rounded-md ring-offset-2 ring-offset-paper transition duration-150 ease-out active:scale-[.97]",
              i === series.at ? "ring-2 ring-ink-900" : "opacity-80 hover:opacity-100",
            )}
            style={{ background: m.image.color }}
          >
            <img src={srcAt(m.image, m.image.widths[0])} alt="" draggable={false} className="h-full w-full object-cover" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The words about a piece. The picture itself stays on the wall, so it is never shown twice. */
export function Panel({ design, complete, view, card, focus, onClose, onSearch, onArtist, onList, onBack, series, onPick, onLook }: Props) {
  const now: Shown | null = design ? { kind: "piece", design, complete } : view;
  // Outlives what it shows by the length of the closing fade.
  const [shown, setShown] = useState(now);
  const wasOpen = useRef(false);
  const returnTo = useRef<HTMLElement | null>(null);
  // Where the list of artists was scrolled to, so coming back from an artist lands on the same names.
  const listScroll = useRef(0);

  if (now && (!shown || keyOf(now) !== keyOf(shown) || (now.kind === "piece" ? now.design !== (shown as typeof now).design || complete !== (shown as typeof now).complete : now !== shown))) setShown(now);
  const open = Boolean(now);
  const key = now && keyOf(now);

  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const away = isSheet() ? "translateY(calc(100% + 1rem))" : "translateY(8px) scale(.98)";
    if (!open) {
      const from = getComputedStyle(el);
      const out = el.animate(
        [{ opacity: from.opacity, transform: from.transform }, { opacity: 0, transform: still() ? "none" : away }],
        { duration: isSheet() ? 240 : 150, easing: isSheet() ? SHEET : OUT, fill: "forwards" },
      );
      out.finished.then(() => {
        setShown(null);
        wasOpen.current = false;
      }, () => {});
      if (el.contains(document.activeElement)) returnTo.current?.focus({ preventScroll: true });
      return () => out.cancel();
    }
    el.scrollTop = key === "artists" ? listScroll.current : 0;
    el.style.transform = "";
    if (!wasOpen.current) {
      wasOpen.current = true;
      returnTo.current = document.activeElement as HTMLElement;
      el.animate([{ opacity: 0, transform: still() ? "none" : away }, { opacity: 1, transform: "none" }], {
        duration: isSheet() ? 400 : 260, easing: isSheet() ? SHEET : OUT, fill: "backwards",
      });
    }
    if (focus) el.focus({ preventScroll: true });
  }, [open, key, card, focus]);

  // On a phone the way back floats just above the sheet, so it follows the sheet's height.
  const back = useRef<HTMLButtonElement>(null);
  const [sheet, setSheet] = useState(0);
  const backable = Boolean(onBack && open && shown?.kind === "artist");
  useLayoutEffect(() => {
    const el = card.current;
    if (!el || !backable) return;
    const watch = new ResizeObserver(() => setSheet(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, [card, backable]);

  // On a phone, pulling the top of the card down closes it.
  const pull = useRef<{ y: number; t: number } | null>(null);
  const onPull = (e: PointerEvent<HTMLDivElement>) => {
    const el = card.current!;
    if (e.type === "pointerdown") {
      pull.current = { y: e.clientY, t: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (!pull.current) return;
    const dy = Math.max(0, e.clientY - pull.current.y);
    if (e.type === "pointermove") {
      el.style.transform = `translateY(${dy}px)`;
      if (back.current) back.current.style.transform = `translateY(${dy}px)`;
      return;
    }
    const speed = dy / Math.max(1, e.timeStamp - pull.current.t);
    pull.current = null;
    if (dy > el.clientHeight / 4 || (dy > 24 && speed > FLING_CLOSED)) return onClose();
    el.style.transform = "";
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 200, easing: OUT });
    if (back.current) {
      back.current.style.transform = "";
      back.current.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 200, easing: OUT });
    }
  };

  if (!shown) return null;
  return (
    <>
      {backable && sheet > 0 && (
        <button
          ref={back}
          onClick={onBack}
          style={{ bottom: `calc(${sheet}px + 1rem)` }}
          className="absolute left-4 z-20 flex h-10 items-center gap-1 rounded-full bg-paper/90 pl-3 pr-4 font-ui text-sm text-ink-800 shadow-[0_0_0_1px_rgba(26,24,37,.06),0_8px_24px_-10px_rgba(26,24,37,.3)] backdrop-blur-xl transition duration-150 ease-out animate-in fade-in slide-in-from-bottom-1 active:scale-[.97] md:hidden"
        >
          <FiChevronLeft aria-hidden size={16} /> Artists
        </button>
      )}
      <aside
        ref={card}
        tabIndex={-1}
        aria-label={labelOf(shown)}
        onScroll={(e) => shown.kind === "artists" && (listScroll.current = e.currentTarget.scrollTop)}
        className={cn(
          "absolute z-20 overflow-y-auto overscroll-contain rounded-3xl bg-paper outline-none",
          "shadow-[0_0_0_1px_rgba(26,24,37,.06),0_20px_50px_-20px_rgba(26,24,37,.35)]",
          shown.kind === "artists" ? "max-h-[72vh]" : "max-h-[44vh]",
          "inset-x-2 bottom-2 md:inset-x-auto md:bottom-auto md:right-4 md:top-[4.75rem] md:max-h-[calc(100%-5.75rem)] md:w-[22.5rem] md:origin-top",
        )}
      >
        <div
          onPointerDown={onPull}
          onPointerMove={onPull}
          onPointerUp={onPull}
          onPointerCancel={onPull}
          className="sticky top-0 z-10 flex h-6 touch-none items-center justify-center bg-paper md:hidden"
        >
          <span aria-hidden className="h-1 w-9 rounded-full bg-ink-300" />
        </div>
        <div className="sticky top-0 z-20 h-0">
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-0 grid h-9 w-9 place-items-center rounded-full bg-paper text-ink-500 transition duration-150 ease-out hover:bg-ink-100 hover:text-ink-900 active:scale-95 md:top-4"
          >
            <FiX aria-hidden size={18} />
          </button>
        </div>
        <div className="px-6 pb-6 md:pt-6">
          {shown.kind === "piece" && (
            <>
              <Heading key={`h:${shown.design.slug}`} design={shown.design} onArtist={(name) => onArtist(artistSlug(name))} />
              {series && <Strip key={series.name} series={series} onPick={onPick} onLook={onLook} />}
              {shown.complete ? (
                <Details
                  key={`d:${shown.design.slug}`}
                  design={shown.design}
                  onSearch={onSearch}
                  series={series && { name: series.name, place: `${series.at + 1} of ${series.members.length}` }}
                />
              ) : (
                // Holds a phone's sheet at full height, which most records fill, so the open piece isn't fitted twice.
                <div className="h-[44vh] md:h-0" />
              )}
            </>
          )}
          {shown.kind === "artist" && onBack && (
            <button onClick={onBack} className="-ml-1 mb-3 hidden items-center gap-0.5 font-ui text-sm text-ink-500 transition-colors duration-150 hover:text-ink-900 md:inline-flex">
              <FiChevronLeft aria-hidden size={16} /> Artists
            </button>
          )}
          {shown.kind === "artist" && <ArtistCard key={shown.artist.slug} artist={shown.artist} info={shown.info} onSearch={onSearch} />}
          {shown.kind === "artists" && <ArtistList artists={shown.artists} info={shown.info} onArtist={onArtist} />}
          {shown.kind === "about" && <AboutCard count={shown.count} artists={shown.artists} onArtists={onList} />}
        </div>
      </aside>
    </>
  );
}
