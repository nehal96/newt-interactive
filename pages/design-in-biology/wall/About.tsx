import { TWITTER_URL, WALL_EMAIL } from "@lib/links";
import { ARTISTS, WALL_PATH } from "@lib/designs/design";
import { LINK, WallLink } from "../Card";

const write = (subject: string) => `mailto:${WALL_EMAIL}?subject=${encodeURIComponent(subject)}`;

export function AboutCard({ count, artists, onArtists }: { count: number; artists: number; onArtists: () => void }) {
  return (
    <div className="animate-in fade-in duration-300 font-body text-base leading-relaxed text-ink-800">
      <h2 className="pr-10 font-title text-2xl leading-tight md:text-3xl text-ink-900">About</h2>
      <p className="mt-4">
        I made this design wall of artwork and imagery primarily from biology at its smallest scales (molecules, cells and microbes) because I love
        noticing it in articles and websites, and feel like it&rsquo;s underrepresented in the art world. So I&rsquo;ve found and collected
        covers, diagrams, renderings, illustrations, posters, animations and more from far and wide, and displayed them on this wall. There are{" "}
        {count} pieces by <WallLink href={`${WALL_PATH}/${ARTISTS}`} onGo={onArtists}>{artists} artists</WallLink>{" "}so far, and I&rsquo;ll keep
        adding more as I come across them.
      </p>
      <p className="mt-4">
        My hope is that you find artists and photographers you love, and that this inspires you to make cool (biological) artwork.
      </p>
      <p className="mt-4">
        If you made something here and would like it updated, credited differently or taken down, please{" "}
        <a href={write("Design in Biology: a piece of mine")} className={LINK}>email me</a> or{" "}
        <a href={TWITTER_URL} target="_blank" rel="noreferrer" className={LINK}>DM me on X</a>. And if you know a piece that belongs on the
        wall, please <a href={write("Design in Biology: a suggestion")} className={LINK}>share it with me</a>.
      </p>
      <p className="mt-4 text-ink-500">&mdash; Nehal Udyavar</p>
    </div>
  );
}
