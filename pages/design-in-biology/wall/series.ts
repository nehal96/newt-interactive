// A series shows on the wall as stacks, about one for every three pieces, each holding the whole series. A run of covers
// shows every piece instead, one to a tile.
import type { Piece } from "@lib/designs/design";

const isApart = (set: Piece[]) => set.every((p) => p.issue !== undefined);
const byText = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
const byTitle = (a: Piece, b: Piece) => byText(a.title, b.title);
const byIssue = (a: Piece, b: Piece) => (a.year ?? 0) - (b.year ?? 0) || byText(a.issue!, b.issue!);

/** Each series' pieces in order: covers by issue, the rest by title, so "Ecotherapy 2" comes before "Ecotherapy 10". */
export function seriesOf(pieces: Piece[]) {
  const members = new Map<string, Piece[]>();
  for (const p of pieces) if (p.series) members.set(p.series, [...(members.get(p.series) ?? []), p]);
  for (const list of members.values()) list.sort(isApart(list) ? byIssue : byTitle);
  for (const [name, list] of members) if (list.length < 2) members.delete(name);
  return members;
}

// About one stack per this many pieces, so a big series turns up in several places on the wall rather than one.
const STACK = 3;

/** Where each tile of a series starts out: evenly spaced through it. */
function stackStarts(set: Piece[]) {
  const n = set.length;
  const count = isApart(set) ? n : Math.ceil(n / STACK);
  return Array.from({ length: count }, (_, k) => Math.round((k * n) / count));
}

/**
 * The wall's pieces with each series stacked. The mixed order already spreads a series out, so each stack takes the
 * place of one of its pieces, spaced through them. A stack's tile is the piece in front: where it starts out, unless
 * `fronts` names another.
 */
export function arrange(pieces: Piece[], members: Map<string, Piece[]>, fronts: ReadonlyMap<string, Piece>): Piece[] {
  const seen = new Map<string, number>();
  const out: Piece[] = [];
  for (const p of pieces) {
    const set = p.series ? members.get(p.series) : undefined;
    if (!set) {
      out.push(p);
      continue;
    }
    const n = seen.get(p.series!) ?? 0;
    seen.set(p.series!, n + 1);
    const starts = stackStarts(set);
    const k = starts.indexOf(n);
    if (k < 0) continue;
    const stack = `${p.series}#${k}`;
    const front = fronts.get(stack) ?? set[starts[k]];
    out.push(isApart(set) ? { ...front, stack, stand: set[k] } : { ...front, stack, stand: set[0], count: set.length, members: set });
  }
  return out;
}

/**
 * Brings `piece` to the front of a tile of its series: `open` if that is one of them, else one already showing it, else
 * the one that starts nearest before it. Where every piece has its own tile, the two pieces trade places, so each is
 * still on the wall once. Returns the new fronts (the same map when nothing changes) and the tile.
 */
export function bringToFront(piece: Pick<Piece, "slug" | "series">, members: Map<string, Piece[]>, fronts: ReadonlyMap<string, Piece>, open: string | null) {
  const set = piece.series ? members.get(piece.series) : undefined;
  const at = set ? set.findIndex((p) => p.slug === piece.slug) : -1;
  if (!set || at < 0) return { fronts, stack: null };
  const starts = stackStarts(set);
  const ids = starts.map((_, k) => `${piece.series}#${k}`);
  const showing = (k: number) => fronts.get(ids[k]) ?? set[starts[k]];
  const held = ids.findIndex((_, i) => showing(i) === set[at]);
  const k = [ids.indexOf(open ?? ""), held, starts.findLastIndex((s) => s <= at)].find((i) => i >= 0)!;
  if (showing(k) === set[at]) return { fronts, stack: ids[k] };
  const next = new Map(fronts).set(ids[k], set[at]);
  if (isApart(set)) next.set(ids[held], showing(k));
  return { fronts: next, stack: ids[k] };
}
