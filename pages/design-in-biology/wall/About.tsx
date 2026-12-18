import { TWITTER_URL, WALL_EMAIL } from "@lib/links";
import { WALL_PATH } from "@lib/designs/design";
import { LINK, WallLink } from "../Card";

const write = (subject: string) => `mailto:${WALL_EMAIL}?subject=${encodeURIComponent(subject)}`;

export function AboutCard({ count, artists, onArtists }: { count: number; artists: number; onArtists: () => void }) {
  return (
    <div className="animate-in fade-in duration-300 font-body text-base leading-relaxed text-ink-800">
      <h2 className="pr-10 font-title text-2xl leading-tight md:text-3xl text-ink-900">About</h2>
      <p className="mt-4">
        A wall of design from biology: covers, diagrams, renderings, posters and the drawings behind them. {count} pieces by{" "}
        <WallLink href={`${WALL_PATH}/artists`} onGo={onArtists}>{artists} artists</WallLink>, collected one at a time by{" "}
        <a href={TWITTER_URL} target="_blank" rel="noreferrer" className={LINK}>Nehal Udyavar</a>.
      </p>
      <p className="mt-4">
        Every piece is credited to the people who made it and links to where it was first published. The work is theirs.
      </p>
      <p className="mt-4">
        If you made something here and would like it credited differently, or taken down, please{" "}
        <a href={write("Design in Biology: a piece of mine")} className={LINK}>write to me</a>. And if you know a piece that belongs on the
        wall, <a href={write("Design in Biology: a suggestion")} className={LINK}>send it over</a>.
      </p>
    </div>
  );
}
