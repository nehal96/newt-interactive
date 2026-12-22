import type { GetStaticProps } from "next";
import { SeoHead, SubscribeForm } from "@ui/article";
import { PageShell } from "@ui/layout";
import { ArchiveRow, FeaturedPiece, PieceRow } from "@ui/site/Homepage";
import { WallWindow } from "@ui/site/WallWindow/WallWindow";
import { archivedPieces, featuredPiece, restOfPieces } from "@lib/content";
import { EMAIL_HREF, TWITTER_URL } from "@lib/links";
import { type WindowTiles, windowTiles } from "@lib/designs/window";

const DESCRIPTION =
  "Interactive, educational explainers and playgrounds on topics in science, technology, engineering, and math";

const metadata = {
  description: DESCRIPTION,
  keywords: DESCRIPTION,
  ogImage: "https://www.newtinteractive.com/logo-banner.png",
  url: "https://www.newtinteractive.com",
  ogType: "website" as const,
};

const linkClass =
  "text-ink-800 underline decoration-ink-300 underline-offset-2 transition-colors hover:text-ink-900 hover:decoration-ink-500";

type Props = { wall: WindowTiles | null };

export const getStaticProps: GetStaticProps<Props> = async () => {
  // The homepage still builds if the wall's database can't be reached; it just has no window.
  const wall = await windowTiles().catch(() => null);
  return { props: { wall }, revalidate: 3600 };
};

export default function Home({ wall }: Props) {
  return (
    <>
      <SeoHead metadata={metadata} />
      <PageShell>
        <h1 className="sr-only">Newt Interactive — {DESCRIPTION}</h1>
        {wall && <WallWindow tiles={wall} />}
        <div className="px-3 pt-3 md:px-[clamp(1rem,4vw,5rem)] md:pt-4">
          <div className="mx-auto max-w-[82rem]">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
              {featuredPiece && (
                <FeaturedPiece
                  piece={featuredPiece}
                  className="lg:sticky lg:top-[4.5rem] lg:h-[min(calc(100vh-5.5rem),46rem)]"
                />
              )}
              <div className="px-2 lg:px-8">
                {restOfPieces.map((piece) => (
                  <PieceRow key={piece.href} piece={piece} />
                ))}

                {archivedPieces.length > 0 && (
                  <section className="mt-14 sm:mt-16">
                    <h2 className="border-b border-ink-200 pb-2 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-ink-500">
                      Archive
                    </h2>
                    {archivedPieces.map((piece) => (
                      <ArchiveRow key={piece.href} piece={piece} />
                    ))}
                  </section>
                )}
              </div>
            </div>

            <section
              id="subscribe"
              className="px-2 py-16 sm:py-20 xl:grid xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:gap-x-4 xl:px-0"
            >
              <p className="max-w-[34rem] font-ui text-base leading-relaxed tracking-[-0.005em] text-ink-500 sm:text-[1.0625rem]">
                Interactive explainers and playgrounds on topics in science,
                technology, engineering, and math.
              </p>

              <div className="mt-10 sm:mt-12 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:mt-0 xl:px-8">
                <SubscribeForm variant="bare" />
              </div>
              <p className="mt-8 max-w-[34rem] font-ui text-[0.9375rem] leading-relaxed text-ink-500">
                If you have suggestions, found bugs, or just want to reach out,
                feel free to{" "}
                <a
                  href={TWITTER_URL}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={linkClass}
                >
                  DM me on Twitter
                </a>{" "}
                or{" "}
                <a
                  href={EMAIL_HREF}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={linkClass}
                >
                  send me an email
                </a>
                .
              </p>
            </section>
          </div>
        </div>
      </PageShell>
    </>
  );
}
