// A series shows on the wall as stacks: about one for every three pieces, each holding the whole series.
import type { Piece } from "@lib/designs/design";

/** Each series' pieces in title order, so "Ecotherapy 2" comes before "Ecotherapy 10". */
export function seriesOf(pieces: Piece[]) {
  const members = new Map<string, Piece[]>();
  for (const p of pieces) if (p.series) members.set(p.series, [...(members.get(p.series) ?? []), p]);
  for (const list of members.values()) list.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
  for (const [name, list] of members) if (list.length < 2) members.delete(name);
  return members;
}

// About one stack per this many pieces, so a big series turns up in several places on the wall rather than one.
const STACK = 3;

/** Where each stack of a series of `n` starts out, in title order: evenly spaced through the series. */
function stackStarts(n: number) {
  const count = Math.ceil(n / STACK);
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
    const starts = stackStarts(set.length);
    const k = starts.indexOf(n);
    if (k < 0) continue;
    const stack = `${p.series}#${k}`;
    out.push({ ...(fronts.get(stack) ?? set[starts[k]]), stack, count: set.length, members: set });
  }
  return out;
}

/**
 * Brings `piece` to the front of a stack of its series: `open` if that is one of them, else one already showing it,
 * else the one that starts nearest before it. Returns the new fronts (the same map when nothing changes) and the stack.
 */
export function bringToFront(piece: Pick<Piece, "slug" | "series">, members: Map<string, Piece[]>, fronts: ReadonlyMap<string, Piece>, open: string | null) {
  const set = piece.series ? members.get(piece.series) : undefined;
  const at = set ? set.findIndex((p) => p.slug === piece.slug) : -1;
  if (!set || at < 0) return { fronts, stack: null };
  const starts = stackStarts(set.length);
  const ids = starts.map((_, k) => `${piece.series}#${k}`);
  const showing = (k: number) => fronts.get(ids[k]) ?? set[starts[k]];
  const k = [ids.indexOf(open ?? ""), ids.findIndex((_, i) => showing(i) === set[at]), starts.findLastIndex((s) => s <= at)].find((i) => i >= 0)!;
  return { fronts: showing(k) === set[at] ? fronts : new Map(fronts).set(ids[k], set[at]), stack: ids[k] };
}
