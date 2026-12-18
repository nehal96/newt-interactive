// The words about a piece, as the wall's card and the inbox both print them.
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FiArrowUpRight, FiChevronDown } from "react-icons/fi";
import { cn } from "@lib/utils";
import { artistSlug } from "@lib/designs/artists";
import { type Design, WALL_PATH, formatYear, roundOf } from "@lib/designs/design";
import { Latin } from "./Latin";

export const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const isSheet = () => !matchMedia("(min-width: 768px)").matches;

type Search = {
  /** Makes tags and sets into searches of the wall. Left out, they are plain text. */
  onSearch?: (q: string) => void;
  /** Makes each maker's name a link to their page on the wall. */
  onArtist?: (name: string) => void;
};

export const LINK = "text-left underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900";

/** A real link, so it can be opened in a new tab or shared, that otherwise moves the wall in place. */
export function WallLink({ href, onGo, children, className }: { href: string; onGo: () => void; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      className={className ?? LINK}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onGo();
      }}
    >
      {children}
    </a>
  );
}

function Searchable({ q, onSearch, children }: Search & { q: string; children: ReactNode }) {
  if (!onSearch) return <>{children}</>;
  return (
    <button onClick={() => onSearch(q)} className={LINK}>
      {children}
    </button>
  );
}

// Long enough for most descriptions whole; the rest fold here. Phones fold sooner, to keep the facts in view.
const LINES = { card: 7, sheet: 4 };

/** Text that folds when it is long. One line over the limit isn't worth a button, so that shows in full. */
export function Foldable({ children, credit, latin }: { children: string; credit?: string; latin: string[] }) {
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

export function Heading({ design, onArtist }: Search & { design: Design }) {
  const { makers } = design;
  return (
    <div className="animate-in fade-in duration-300">
      <h2 className="pr-10 font-title text-xl leading-tight md:text-2xl text-ink-900 [text-wrap:balance]">
        <Latin names={design.latin} title>{design.title}</Latin>
      </h2>
      {makers.length > 0 && (
        <ul className="mt-2 font-ui text-sm text-ink-700">
          {makers.map((m) => (
            <li key={m.name + m.role}>
              {onArtist ? (
                <WallLink href={`${WALL_PATH}/artists/${artistSlug(m.name)}`} onGo={() => onArtist(m.name)}>{m.name}</WallLink>
              ) : (
                m.name
              )}
              {m.role && <span className="text-ink-500">, {m.role}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const TAG = "rounded-full bg-ink-100 px-3 py-1 font-ui text-xs text-ink-700";

type DetailsProps = Search & {
  design: Design;
  /** `place` says where the piece falls in it: "3 of 12". */
  series: { name: string; place?: string } | null;
};

export function Details({ design, onSearch, series }: DetailsProps) {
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
          <Searchable q={series.name} onSearch={onSearch}>{series.name}</Searchable>
          {series.place && <span className="text-ink-500">, {series.place}</span>}
        </>
      ),
    ],
    [
      "Competition",
      round && (
        <>
          <Searchable q={round} onSearch={onSearch}>{round}</Searchable>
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
              {onSearch ? (
                <button onClick={() => onSearch(t)} className={cn(TAG, "transition duration-150 ease-out active:scale-[.97] hover:bg-ink-200 hover:text-ink-900")}>
                  {t}
                </button>
              ) : (
                <span className={cn(TAG, "block")}>{t}</span>
              )}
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
