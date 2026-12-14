// A mixed order for the wall. The same pieces always give the same order, so a link or a reload finds the wall unchanged.
import { type Design, colorName } from "./design";

const maker = (d: Design) => d.makers[0]?.name ?? d.publication ?? "";

/** A number from 0 to 1 that looks random but belongs to the text. */
function chance(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/**
 * Deals each maker's pieces evenly along the whole order. A plain shuffle leaves clumps, and more of them the more one
 * maker has on the wall.
 */
export function spread(designs: Design[]): Design[] {
  const byMaker = new Map<string, Design[]>();
  for (const d of designs) byMaker.set(maker(d), [...(byMaker.get(maker(d)) ?? []), d]);
  return [...byMaker]
    .flatMap(([name, own]) => {
      const start = chance(name);
      return own
        .sort((a, b) => chance(a.slug) - chance(b.slug))
        .map((design, i) => ({ design, at: (i + start * 0.6 + chance(`${design.slug}~`) * 0.4) / own.length }));
    })
    .sort((a, b) => a.at - b.at)
    .map((x) => x.design);
}

/** How much two pieces would look like a pair if they touched. */
export function alike(a: Design, b: Design) {
  const ground = (d: Design) => d.palette[0] && colorName(d.palette[0]);
  return (maker(a) === maker(b) ? 4 : 0) + (a.subject && a.subject === b.subject ? 3 : 0) + (ground(a) === ground(b) ? 1 : 0);
}
