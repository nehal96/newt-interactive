import Image from "next/image";
import Link from "next/link";
import type { Piece } from "@lib/piece";
import CoverArt from "@ui/site/CoverArt";

type UpNextProps = { piece: Piece };

/** The link to another piece at the end of an article. */
export default function UpNext({ piece }: UpNextProps) {
  return (
    <nav aria-label="Up next" className="mx-auto mt-14 w-full max-w-prose md:mt-20">
      <Link
        href={piece.href}
        className="group grid grid-cols-[1fr_auto] items-center gap-5 border-t border-ink-200/70 pt-6 sm:gap-8"
      >
        <span className="min-w-0">
          <span className="block font-mono text-[0.6875rem] uppercase tracking-[0.09em] text-ink-500">
            Next
          </span>
          <span className="mt-1.5 block font-title text-xl leading-snug text-ink-900 transition-colors group-hover:text-indigo-700 sm:text-[1.375rem]">
            {piece.title}
          </span>
          <span className="mt-1.5 block font-ui text-[0.9375rem] leading-relaxed text-ink-500">
            {piece.subtitle}
          </span>
        </span>
        <span className="relative block aspect-[16/9] w-28 shrink-0 overflow-hidden rounded bg-white ring-1 ring-ink-200/70 sm:w-40">
          {piece.art ? (
            <CoverArt motif={piece.art} className="h-full w-full" />
          ) : (
            <Image
              src={piece.cover}
              alt=""
              fill
              sizes="(min-width: 640px) 160px, 112px"
              className="object-cover"
            />
          )}
        </span>
      </Link>
    </nav>
  );
}
