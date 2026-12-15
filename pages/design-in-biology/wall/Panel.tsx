import { type PointerEvent, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FiArrowUpRight, FiChevronDown, FiX } from "react-icons/fi";
import { cn } from "@lib/utils";
import { Latin } from "../Latin";
import { type Design, type Piece, formatYear, roundOf, srcAt } from "@lib/designs/design";

const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
// The curve iOS sheets use.
const SHEET = "cubic-bezier(0.32, 0.72, 0, 1)";
const FLING_CLOSED = 0.5;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isSheet = () => !matchMedia("(min-width: 768px)").matches;

type Props = {
  design: Design | null;
  card: RefObject<HTMLElement | null>;
  /** Opened from the keyboard, so focus should follow. */
  focus: boolean;
  onClose: () => void;
  onSearch: (q: string) => void;
  /** The open piece's series, when it has one: its pieces in order, and where this one falls. */
  series: { name: string; at: number; members: Piece[] } | null;
  onPick: (piece: Piece) => void;
};

// Long enough for most descriptions whole; the rest fold here. Phones fold sooner, to keep the facts in view.
const LINES = { card: 7, sheet: 4 };

/** Text that folds when it is long. One line over the limit isn't worth a button, so that shows in full. */
function Foldable({ children, credit, latin }: { children: string; credit?: string; latin: string[] }) {
  const text = useRef<HTMLParagraphElement>(null);
  const [lines, setLines] = useState(LINES.card);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const measure = () => {
      const limit = isSheet() ? LINES.sheet : LINES.card;
      const el = text.current!;
      setLines(limit);
      setLong(Math.round(el.scrollHeight / parseFloat(getComputedStyle(el).lineHeight)) > limit + 1);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [children]);

  const toggle = () => {
    const el = text.current!;
    const from = el.offsetHeight;
    flushSync(() => setOpen(!open));
    if (!still()) el.animate([{ height: `${from}px` }, { height: `${el.offsetHeight}px` }], { duration: open ? 160 : 220, easing: OUT });
  };

  const folded = long && !open;
  return (
    <>
      <p
        ref={text}
        onClick={folded ? toggle : undefined}
        className={cn("overflow-hidden font-body text-sm leading-relaxed text-ink-600", folded && "cursor-pointer")}
        style={folded ? { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines } : undefined}
      >
        <Latin names={latin}>{children}</Latin>
      </p>
      {(credit || long) && (
        <div className="mt-1.5 flex items-center justify-between font-ui text-xs text-ink-500">
          <span>{credit}</span>
          {long && (
            <button
              onClick={toggle}
              aria-expanded={open}
              aria-label={open ? "Show less" : "Show more"}
              className="relative text-ink-400 transition-colors before:absolute before:-inset-3 hover:text-ink-900"
            >
              <FiChevronDown aria-hidden size={16} className={cn("transition-transform duration-200 ease-out", open && "rotate-180")} />
            </button>
          )}
        </div>
      )}
    </>
  );
}

type HeadingProps = { design: Design } & Pick<Props, "onSearch">;

function Heading({ design, onSearch }: HeadingProps) {
  const { makers } = design;
  return (
    <div className="animate-in fade-in duration-300">
      <h2 className="pr-10 font-title text-2xl leading-tight text-ink-900 [text-wrap:balance]">
        <Latin names={design.latin} title>{design.title}</Latin>
      </h2>
      {makers.length > 0 && (
        <ul className="mt-2 font-ui text-sm text-ink-700">
          {makers.map((m) => (
            <li key={m.name + m.role}>
              <button onClick={() => onSearch(m.name)} className="underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900">
                {m.name}
              </button>
              {m.role && <span className="text-ink-500">, {m.role}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type StripProps = { series: NonNullable<Props["series"]> } & Pick<Props, "onPick">;

/** Stays mounted while its series is open, so its scroll survives a pick. */
function Strip({ series, onPick }: StripProps) {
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

type DetailsProps = { design: Design } & Pick<Props, "onSearch" | "series">;

function Details({ design, onSearch, series }: DetailsProps) {
  const { makers, publication, issue, note, description, tags, details, latin, palette, credit, sourceUrl, sourceText, format, subject, award } = design;
  const year = formatYear(design);
  const round = roundOf(design);
  const facts: [string, ReactNode][] = [
    // Apart, because a piece can be printed years after it was made.
    ["Year", year],
    ["Published in", [publication, issue].filter(Boolean).join(", ")],
    [
      "Series",
      series && (
        <>
          <button onClick={() => onSearch(series.name)} className="underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900">
            {series.name}
          </button>
          <span className="text-ink-500">, {series.at + 1} of {series.members.length}</span>
        </>
      ),
    ],
    [
      "Competition",
      round && (
        <>
          <button onClick={() => onSearch(round)} className="text-left underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900">
            {round}
          </button>
          {award && <span className="text-ink-500">, <span className="whitespace-nowrap">{award}</span></span>}
        </>
      ),
    ],
    ["Subject", subject && subject !== design.title && <Latin names={latin}>{subject}</Latin>],
    ["Format", format && format[0].toUpperCase() + format.slice(1)],
    ...details.map((d): [string, ReactNode] => [d.label, <Latin names={latin}>{d.value}</Latin>]),
    ["Credit", credit && <Latin names={latin}>{credit}</Latin>],
  ];
  const shown = facts.filter(([, v]) => v);
  return (
    <div className="animate-in fade-in duration-300">
      {note && <p className="mt-5 font-body text-base leading-relaxed text-ink-900"><Latin names={latin}>{note}</Latin></p>}
      {/* Written for search, not reading: next to the source's text it is a second voice. Here it stands in for the picture. */}
      {description && <p className="sr-only">{description}</p>}
      {sourceText && (
        <blockquote className="mt-4">
          <Foldable latin={latin} credit={sourceUrl ? `From ${new URL(sourceUrl).hostname.replace(/^www\./, "")}` : undefined}>
            {sourceText}
          </Foldable>
        </blockquote>
      )}
      <dl className="mt-5 grid grid-cols-[5.75rem_minmax(0,1fr)] md:grid-cols-[6.25rem_minmax(0,1fr)] gap-y-1.5 border-t border-ink-200 pt-4 font-ui text-[0.8125rem] leading-5 md:gap-y-2 md:text-sm">
        {shown.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-500">{label}</dt>
            <dd className="text-ink-800">{value}</dd>
          </div>
        ))}
        {palette.length > 0 && (
          <>
            <dt className="text-ink-500">Colours</dt>
            <dd className="flex gap-1.5">
              {palette.map((hex) => (
                <span key={hex} title={hex} className="h-5 w-5 rounded-full border border-ink-900/10" style={{ background: hex }} />
              ))}
            </dd>
          </>
        )}
      </dl>
      {tags.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Tags">
          {tags.map((t) => (
            <li key={t}>
              <button onClick={() => onSearch(t)} className="rounded-full bg-ink-100 px-3 py-1 font-ui text-xs text-ink-700 transition duration-150 ease-out active:scale-[.97] hover:bg-ink-200 hover:text-ink-900">
                {t}
              </button>
            </li>
          ))}
        </ul>
      )}
      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex items-center gap-1 font-ui text-sm text-ink-900 underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900"
        >
          See the source <FiArrowUpRight aria-hidden />
        </a>
      )}
    </div>
  );
}

/** The words about a piece. The picture itself stays on the wall, so it is never shown twice. */
export function Panel({ design, card, focus, onClose, onSearch, series, onPick }: Props) {
  // Outlives `design` by the length of the closing fade.
  const [shown, setShown] = useState(design);
  const wasOpen = useRef(false);
  const returnTo = useRef<HTMLElement | null>(null);

  if (design && design !== shown) setShown(design);

  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const away = isSheet() ? "translateY(calc(100% + 1rem))" : "translateY(8px) scale(.98)";
    if (!design) {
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
    el.scrollTop = 0;
    el.style.transform = "";
    if (!wasOpen.current) {
      wasOpen.current = true;
      returnTo.current = document.activeElement as HTMLElement;
      el.animate([{ opacity: 0, transform: still() ? "none" : away }, { opacity: 1, transform: "none" }], {
        duration: isSheet() ? 400 : 260, easing: isSheet() ? SHEET : OUT, fill: "backwards",
      });
    }
    if (focus) el.focus({ preventScroll: true });
  }, [design, card, focus]);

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
      return;
    }
    const speed = dy / Math.max(1, e.timeStamp - pull.current.t);
    pull.current = null;
    if (dy > el.clientHeight / 4 || (dy > 24 && speed > FLING_CLOSED)) return onClose();
    el.style.transform = "";
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 200, easing: OUT });
  };

  if (!shown) return null;
  return (
    <aside
      ref={card}
      tabIndex={-1}
      aria-label={shown.title}
      className={cn(
        "absolute z-20 overflow-y-auto overscroll-contain rounded-3xl bg-paper outline-none",
        "shadow-[0_0_0_1px_rgba(26,24,37,.06),0_20px_50px_-20px_rgba(26,24,37,.35)]",
        "inset-x-2 bottom-2 max-h-[44vh] md:inset-x-auto md:bottom-auto md:right-4 md:top-[4.75rem] md:max-h-[calc(100%-5.75rem)] md:w-[22.5rem] md:origin-top",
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
        <Heading key={`h:${shown.slug}`} design={shown} onSearch={onSearch} />
        {series && <Strip key={series.name} series={series} onPick={onPick} />}
        <Details key={`d:${shown.slug}`} design={shown} onSearch={onSearch} series={series} />
      </div>
    </aside>
  );
}
