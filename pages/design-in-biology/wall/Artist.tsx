// The card for one artist, while the wall shows only their pieces.
import type { ComponentType, ReactNode } from "react";
import { FiArrowUpRight, FiShoppingBag } from "react-icons/fi";
import { SiArtstation, SiBehance, SiBluesky, SiDribbble, SiEtsy, SiInstagram, SiPatreon, SiSubstack, SiThreads, SiTumblr, SiVimeo, SiX, SiYoutube } from "react-icons/si";
import { type Artist, type ArtistInfo, type LinkKind, yearsOf } from "@lib/designs/artists";
import { Foldable, LINK, hostOf } from "../Card";

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

// Matched on the link's host, so a label like "Biogenetic Blooms (Substack)" still finds its icon.
const SOCIAL: [RegExp, string, ComponentType<{ size?: number }>][] = [
  [/(^|\.)instagram\.com$/, "Instagram", SiInstagram],
  [/(^|\.)behance\.net$/, "Behance", SiBehance],
  [/(^|\.)dribbble\.com$/, "Dribbble", SiDribbble],
  [/(^|\.)(x|twitter)\.com$/, "X", SiX],
  [/(^|\.)bsky\.app$/, "Bluesky", SiBluesky],
  [/(^|\.)threads\.net$/, "Threads", SiThreads],
  [/(^|\.)vimeo\.com$/, "Vimeo", SiVimeo],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube", SiYoutube],
  [/(^|\.)substack\.com$/, "Substack", SiSubstack],
  [/(^|\.)patreon\.com$/, "Patreon", SiPatreon],
  [/(^|\.)etsy\.com$/, "Etsy", SiEtsy],
  [/(^|\.)artstation\.com$/, "ArtStation", SiArtstation],
  [/(^|\.)tumblr\.com$/, "Tumblr", SiTumblr],
];

const socialOf = (url: string) => {
  const host = hostOf(url);
  return host === null ? undefined : SOCIAL.find(([pattern]) => pattern.test(host));
};

// The links that read better as a labelled fact than as an icon. An untagged link that isn't a profile counts as more work.
const ROWS: [Exclude<LinkKind, "shop">, string][] = [
  ["agent", "Agent"],
  ["studio", "Studio"],
  ["work", "Works at"],
  ["more", "More work"],
];

const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className={LINK}>
    {children}
    <FiArrowUpRight aria-hidden className="ml-0.5 inline align-[-0.1em] text-ink-400" />
  </a>
);

type Props = {
  artist: Artist;
  info: ArtistInfo | null;
  onSearch: (q: string) => void;
};

export function ArtistCard({ artist, info, onSearch }: Props) {
  const count = artist.slugs.length;
  const years = yearsOf(artist);
  const roles = artist.roles.slice(0, 3);
  const links = info?.links ?? [];
  const aboutHost = info?.aboutUrl ? hostOf(info.aboutUrl) : null;
  // Profiles first, then shops.
  const icons = [
    ...links.flatMap((l) => {
      const s = !l.kind && socialOf(l.url);
      return s ? [{ ...l, name: s[1], Icon: s[2] }] : [];
    }),
    ...links.filter((l) => l.kind === "shop").map((l) => ({ ...l, name: l.label, Icon: FiShoppingBag as ComponentType<{ size?: number }> })),
  ];
  const kindOf = (l: (typeof links)[number]): LinkKind | null => l.kind ?? (socialOf(l.url) ? null : "more");
  const facts: [string, ReactNode][] = [
    ["On the wall", `${count} ${count === 1 ? "piece" : "pieces"}${years ? `, ${years}` : ""}`],
  ];
  if (artist.publications.length > 0)
    facts.push([
      "Published in",
      <ul>
        {artist.publications.slice(0, 6).map((p) => (
          <li key={p}>
            <button onClick={() => onSearch(p)} className={LINK}>{p}</button>
          </li>
        ))}
      </ul>,
    ]);

  for (const [kind, label] of ROWS) {
    const these = links.filter((l) => kindOf(l) === kind);
    if (these.length)
      facts.push([
        label,
        <ul>
          {these.map((l) => (
            <li key={l.url}>
              <External href={l.url}>{l.label}</External>
            </li>
          ))}
        </ul>,
      ]);
  }

  return (
    <div className="animate-in fade-in duration-300">
      <h2 className="pr-10 font-title text-2xl leading-tight md:text-3xl text-ink-900 [text-wrap:balance]">{artist.name}</h2>
      {(roles.length > 0 || info?.lived) && (
        <p className="mt-1.5 font-ui text-sm text-ink-600">
          {roles.length > 0 && capital(roles.join(", "))}
          {info?.lived && <span className="text-ink-500">{roles.length > 0 ? ", " : ""}{info.lived}</span>}
        </p>
      )}

      {(info?.website || icons.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center">
          {info?.website && (
            <a
              href={info.website}
              target="_blank"
              rel="noreferrer"
              className="mr-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-ink-900 px-4 font-ui text-sm text-paper transition duration-150 ease-out hover:bg-ink-700 active:scale-[.97]"
            >
              Website <FiArrowUpRight aria-hidden />
            </a>
          )}
          {icons.map(({ url, name, Icon }) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noreferrer"
              aria-label={name}
              title={name}
              className="grid h-8 w-8 place-items-center rounded-[10px] text-ink-500 transition duration-150 ease-out hover:bg-ink-100 hover:text-ink-900 active:scale-95"
            >
              <Icon size={16} />
            </a>
          ))}
        </div>
      )}

      {info?.note && <p className="mt-5 font-body text-base leading-relaxed text-ink-900">{info.note}</p>}
      {info?.about && info.aboutUrl && (
        <div className="mt-5">
          <Foldable latin={[]} credit={aboutHost ? `${info.aboutAdapted ? "Adapted from" : "From"} ${aboutHost}` : undefined}>{info.about}</Foldable>
        </div>
      )}

      <dl className="mt-5 grid grid-cols-[5.75rem_minmax(0,1fr)] gap-y-2 border-t border-ink-200 pt-4 font-ui text-[0.8125rem] leading-5 md:grid-cols-[6.25rem_minmax(0,1fr)] md:text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-500">{label}</dt>
            <dd className="text-ink-800">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
