// Everyone whose work is on the wall, filed by surname like the index of a book.
import { useMemo, useState } from "react";
import { type Artist, type ArtistInfo, sortKeyOf } from "@lib/designs/artists";
import { WALL_PATH } from "@lib/designs/design";
import { WallLink } from "../Card";

type Props = {
  artists: Artist[];
  info: ReadonlyMap<string, ArtistInfo>;
  onArtist: (slug: string) => void;
};

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function ArtistList({ artists, info, onArtist }: Props) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    const sorted = artists
      .filter((a) => words.every((w) => fold(a.name).includes(w)))
      .map((a) => ({ a, key: sortKeyOf(a.name, info.get(a.slug)) }))
      .sort((x, y) => x.key.localeCompare(y.key));
    const out: [string, Artist[]][] = [];
    for (const { a, key } of sorted) {
      const letter = /[a-z]/.test(key[0]) ? key[0].toUpperCase() : "#";
      if (out[out.length - 1]?.[0] !== letter) out.push([letter, []]);
      out[out.length - 1][1].push(a);
    }
    return out;
  }, [artists, info, q]);

  return (
    <div className="animate-in fade-in duration-300">
      <h2 className="pr-10 font-title text-2xl leading-tight md:text-3xl text-ink-900">Artists</h2>
      <p className="mt-1.5 font-ui text-sm text-ink-600">The {artists.length} people and studios whose work is on the wall.</p>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find a name"
        aria-label="Find an artist"
        className="mt-4 h-10 w-full rounded-full bg-ink-100 px-4 font-ui text-sm text-ink-900 outline-none placeholder:text-ink-400 focus-visible:ring-2 focus-visible:ring-ink-300"
      />
      {groups.length === 0 && <p className="mt-6 font-ui text-sm text-ink-500">No one by that name.</p>}
      {groups.map(([letter, list]) => (
        <section key={letter} className="mt-5">
          <h3 className="font-mono text-xs uppercase tracking-wider text-ink-400">{letter}</h3>
          <ul className="mt-1.5">
            {list.map((a) => (
              <li key={a.slug}>
                <WallLink
                  href={`${WALL_PATH}/artists/${a.slug}`}
                  onGo={() => onArtist(a.slug)}
                  className="-mx-2 flex items-baseline justify-between gap-3 rounded-lg px-2 py-1 font-ui text-sm text-ink-800 transition-colors duration-150 hover:bg-ink-100 hover:text-ink-900"
                >
                  <span>{a.name}</span>
                  <span className="shrink-0 tabular-nums text-ink-400">{a.slugs.length}</span>
                </WallLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
