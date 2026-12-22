import { useState, type PointerEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@lib/utils";
import { PLOTS } from "@lib/plots";
import CoverArt from "../CoverArt";
import HemePanel from "../HemePanel";
import { BLUSH } from "../HemePanel/palette";
import PlotArt from "../PlotArt";
import {
  KIND_LABEL,
  formatMonth,
  type Piece,
  type SeriesPart,
} from "@lib/content";

const DEFAULT_ACCENT = "#4338ca";

const DATE_CLASS =
  "font-ui text-xs tabular-nums tracking-[0.02em] text-ink-400";

const Cover = ({
  piece,
  sizes,
  priority,
  zoom,
}: {
  piece: Piece;
  sizes: string;
  priority?: boolean;
  zoom: string;
}) => {
  const grow = cn("transition-transform duration-500 ease-out", zoom);

  return piece.art ? (
    <CoverArt motif={piece.art} className={cn("h-full w-full", grow)} />
  ) : (
    <Image
      src={piece.cover}
      alt=""
      fill
      priority={priority}
      sizes={sizes}
      className={cn("object-cover", grow)}
    />
  );
};

const accentVar = (piece: Piece) =>
  ({ "--accent": piece.accent ?? DEFAULT_ACCENT }) as React.CSSProperties;

const Meta = ({ piece }: { piece: Piece }) => (
  <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-ui text-xs">
    <span className="font-mono text-[0.6875rem] uppercase tracking-[0.09em] text-ink-500">
      {KIND_LABEL[piece.kind]}
    </span>
    {piece.parts ? (
      <span className="hidden tabular-nums tracking-[0.02em] text-ink-400 sm:inline">
        {piece.parts.length} parts
      </span>
    ) : null}
    <span className={DATE_CLASS}>{formatMonth(piece.published)}</span>
  </p>
);

const TITLE_CLASS =
  "font-title text-ink-900 underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-ink-300";

/** Title over the molecule, filling whatever height it is given. */
export const FeaturedPiece = ({
  piece,
  className,
}: {
  piece: Piece;
  className?: string;
}) => (
  <div
    className={cn("flex flex-col overflow-hidden rounded-[20px]", className)}
    style={{ background: BLUSH }}
  >
    <Link href={piece.href} className="group block px-6 pt-6 sm:px-9 sm:pt-9">
      <Meta piece={piece} />
      <h2
        className={cn(
          "mt-2 text-[2rem] leading-[1.08] sm:text-[2.5rem]",
          TITLE_CLASS,
        )}
      >
        {piece.title}
      </h2>
      <p className="mt-3 max-w-[24rem] font-ui text-[1.0625rem] leading-relaxed text-ink-500">
        {piece.subtitle}
      </p>
    </Link>
    <HemePanel className="mx-3 mb-3 block h-[19rem] min-h-0 sm:mx-5 sm:mb-5 sm:h-[26rem] lg:h-auto lg:flex-1 lg:basis-0" />
  </div>
);

export const PartsTable = ({
  parts,
  start = 1,
  nested = true,
  onPoint,
}: {
  parts: SeriesPart[];
  start?: number;
  nested?: boolean;
  /** Called with the part under the pointer or focus, and with nothing when it leaves. */
  onPoint?: (index?: number) => void;
}) => (
  <ol className={cn("border-t border-ink-200/50", nested ? "mt-5" : "mt-3")}>
    {parts.map((part, i) => (
      <li key={part.href}>
        <Link
          href={part.href}
          onPointerEnter={(e) => e.pointerType === "mouse" && onPoint?.(i)}
          onPointerLeave={() => onPoint?.()}
          onFocus={() => onPoint?.(i)}
          onBlur={() => onPoint?.()}
          className="group/part flex items-baseline gap-3 border-b border-ink-200/50 py-2 sm:gap-4"
        >
          <span className="w-3 shrink-0 font-mono text-[0.6875rem] tabular-nums text-ink-400 transition-colors group-hover/part:text-indigo-700">
            {start + i}
          </span>
          <span
            className={cn(
              "min-w-0 flex-1 truncate font-ui text-[0.9375rem] transition-colors group-hover/part:text-indigo-700",
              nested ? "text-ink-500" : "text-ink-700",
            )}
          >
            {part.title}
          </span>
          <span
            className={cn("shrink-0", DATE_CLASS, nested && "pr-3 sm:pr-6")}
          >
            {formatMonth(part.published)}
          </span>
        </Link>
      </li>
    ))}
  </ol>
);

/** Plays a row's drawing while the row is hovered or focused. */
function usePointed() {
  const [on, setOn] = useState(false);
  return [
    on,
    {
      onPointerEnter: (e: PointerEvent) =>
        e.pointerType === "mouse" && setOn(true),
      onPointerLeave: () => setOn(false),
      onFocus: () => setOn(true),
      onBlur: () => setOn(false),
    },
  ] as const;
}

const Art = ({
  piece,
  on,
  part,
  className,
}: {
  piece: Piece;
  on: boolean;
  part?: number;
  className: string;
}) =>
  piece.art && PLOTS[piece.art] ? (
    <PlotArt
      motif={piece.art}
      on={on}
      part={part}
      className={cn("aspect-[8/5]", className)}
    />
  ) : (
    <div
      className={cn("relative aspect-[8/5] overflow-hidden rounded", className)}
    >
      <Cover piece={piece} sizes="160px" zoom="group-hover:scale-[1.04]" />
    </div>
  );

export const PieceRow = ({ piece }: { piece: Piece }) => {
  const [on, point] = usePointed();
  const [part, setPart] = useState<number>();
  return (
    <div className="border-b border-ink-200/70 py-9 sm:py-11">
      <Link
        href={piece.href}
        {...point}
        className="group grid grid-cols-[1fr_auto] items-center gap-5 sm:gap-10"
      >
        <div className="min-w-0">
          <Meta piece={piece} />
          <h2
            className={cn(
              "mt-2 text-xl leading-snug sm:text-[1.375rem]",
              TITLE_CLASS,
            )}
          >
            {piece.title}
          </h2>
          <p className="mt-2 font-ui text-[0.9375rem] leading-relaxed text-ink-500">
            {piece.subtitle}
          </p>
        </div>
        <Art piece={piece} on={on} part={part} className="w-28 sm:w-36" />
      </Link>
      {/* Outside the Link — an anchor can't contain the parts' own anchors. */}
      {piece.parts ? (
        <PartsTable parts={piece.parts} onPoint={setPart} />
      ) : null}
    </div>
  );
};

export const ArchiveRow = ({ piece }: { piece: Piece }) => (
  <Link
    href={piece.href}
    className="group flex items-baseline justify-between gap-4 border-b border-ink-200/70 py-3"
  >
    <span className="font-title text-base leading-snug text-ink-600 transition-colors group-hover:text-ink-900 sm:text-lg">
      {piece.title}
    </span>
    <span className={cn("shrink-0", DATE_CLASS)}>
      {formatMonth(piece.published)}
    </span>
  </Link>
);

/* The previous homepage's poster-card set, kept on disk. */

interface TopicCardProps {
  href: string;
  imageSrc: string;
  title: string;
  darkText?: boolean;
  className?: string;
  withTitleBlur?: boolean;
}

interface TopicHeaderProps {
  children: React.ReactNode;
}

interface EdgelessScrollContainerProps {
  children: React.ReactNode;
}

interface TopicCardContainerProps {
  title: string;
  children: React.ReactNode;
  className?: string;
}

export const TopicHeader: React.FC<TopicHeaderProps> = ({ children }) => {
  return (
    <h1 className="text-2xl sm:text-3xl font-semibold text-ink-800 mb-4 sm:mb-6">
      {children}
    </h1>
  );
};

export const TopicCard: React.FC<TopicCardProps> = ({
  href,
  imageSrc,
  title,
  darkText = false,
  className = "",
  withTitleBlur = false,
}) => {
  const textColor = darkText ? "text-ink-800" : "text-white";

  return (
    <Link
      href={href}
      className={cn("mr-4 snap-start flex-shrink-0", className)}
    >
      <div className="relative aspect-[3/4] h-[300px] lg:h-[350px] overflow-hidden rounded-md shadow-md hover:shadow-lg transition-all duration-300 ease-in-out group">
        <Image
          src={imageSrc}
          fill
          sizes="(min-width: 1024px) 263px, 225px"
          className="transition-transform duration-300 ease-in-out group-hover:scale-105 object-cover"
          alt={title}
        />
        {withTitleBlur && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
        )}
        <div>
          <h3
            className={`absolute bottom-4 left-4 text-lg font-semibold ${textColor}`}
          >
            {title}
          </h3>
        </div>
      </div>
    </Link>
  );
};

export const EdgelessScrollContainer: React.FC<
  EdgelessScrollContainerProps
> = ({ children }) => {
  return (
    <div className="w-full max-container">
      <div
        className="flex w-[var(--document-width)]"
        style={{
          marginLeft: "calc(-1 * var(--gutter-size)",
        }}
      >
        <div className="flex scroll-px-[var(--gutter-size)] min-w-full overflow-x-auto overflow-y-hidden snap-x snap-mandatory no-scrollbar relative">
          <div className="shrink-0 w-[var(--gutter-size)]"></div>
          {children}
          <div className="shrink-0 w-[var(--gutter-size)]"></div>
        </div>
      </div>
    </div>
  );
};

export const TopicCardContainer: React.FC<TopicCardContainerProps> = ({
  title,
  children,
  className = "",
}) => {
  return (
    <div className={cn("overflow-hidden mb-14 sm:mb-20", className)}>
      <div className="max-container">
        <TopicHeader>{title}</TopicHeader>
      </div>
      <EdgelessScrollContainer>{children}</EdgelessScrollContainer>
    </div>
  );
};
