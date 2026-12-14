// Search over designs, small enough to run in the browser on every keystroke.
import { type ColorName, type Design, type Format, colorName, decadeOf } from "./design";

export type Filters = { q: string; format: Format | null; decade: string | null; color: ColorName | null };
export const NO_FILTERS: Filters = { q: "", format: null, decade: null, color: null };
export const isFiltered = (f: Filters) => Boolean(f.q.trim() || f.format || f.decade || f.color);

const SYNONYMS = [
  ["hemoglobin", "haemoglobin", "hb"],
  ["tumor", "tumour"],
  ["color", "colour"],
  ["grey", "gray"],
  ["3d", "rendering", "render", "cgi"],
  ["sciam", "scientific american"],
  ["neuron", "neurone", "nerve cell"],
];

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = (s: string) => fold(s).match(/[a-z0-9]+/g) ?? [];

type Entry = { design: Design; fields: { weight: number; words: string[] }[]; colors: Set<ColorName> };

export function buildIndex(designs: Design[]): Entry[] {
  return designs.map((d) => ({
    design: d,
    colors: new Set(d.palette.map(colorName)),
    fields: [
      { weight: 10, text: d.title },
      { weight: 8, text: d.makers.map((m) => m.name).join(" ") },
      { weight: 8, text: d.subject },
      { weight: 6, text: `${d.publication ?? ""} ${d.issue ?? ""}` },
      { weight: 5, text: `${d.tags.join(" ")} ${d.format ?? ""}` },
      { weight: 4, text: `${d.year ?? ""} ${decadeOf(d.year) ?? ""}` },
      { weight: 3, text: [...new Set(d.palette.map(colorName))].join(" ") },
      { weight: 2, text: `${d.description ?? ""} ${d.note ?? ""} ${d.sourceText ?? ""} ${d.makers.map((m) => m.role ?? "").join(" ")}` },
    ].map((f) => ({ weight: f.weight, words: words(f.text ?? "") })),
  }));
}

/** True when the words differ by one insertion, deletion, substitution or swap of neighbours. */
function oneEditApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function wordScore(term: string, word: string) {
  if (term === word) return 1;
  if (word.startsWith(term)) return 0.8;
  if (term.length >= 4 && word.includes(term)) return 0.5;
  if (term.length >= 5 && oneEditApart(term, word)) return 0.4;
  // A typo inside a longer word: "hemoglobn" in "deoxyhemoglobin", or a word not finished yet.
  if (term.length >= 6) {
    for (let i = 0; i + term.length <= word.length; i++) {
      if (oneEditApart(term, word.slice(i, i + term.length)) || oneEditApart(term, word.slice(i, i + term.length + 1))) return 0.3;
    }
  }
  return 0;
}

const best = (e: Entry, term: string) =>
  Math.max(0, ...e.fields.map((f) => f.weight * Math.max(0, ...f.words.map((w) => wordScore(term, w)))));

function termScore(e: Entry, term: string) {
  const group = SYNONYMS.find((g) => g.includes(term));
  if (!group) return best(e, term);
  return Math.max(...group.map((s) => Math.min(...words(s).map((w) => best(e, w)))));
}

/** `closest` means nothing matched every word, so these match only some of them. */
export function search(index: Entry[], f: Filters): { designs: Design[]; closest: boolean } {
  const pool = index.filter(
    (e) =>
      (!f.format || e.design.format === f.format) &&
      (!f.decade || decadeOf(e.design.year) === f.decade) &&
      (!f.color || e.colors.has(f.color)),
  );
  const terms = words(f.q);
  if (terms.length === 0) return { designs: pool.map((e) => e.design), closest: false };
  const scored = pool.map((e) => {
    const scores = terms.map((t) => termScore(e, t));
    return { design: e.design, hits: scores.filter(Boolean).length, score: scores.reduce((a, b) => a + b, 0) };
  });
  const rank = (rows: typeof scored) => rows.sort((a, b) => b.hits - a.hits || b.score - a.score).map((r) => r.design);
  const all = scored.filter((r) => r.hits === terms.length);
  if (all.length) return { designs: rank(all), closest: false };
  return { designs: rank(scored.filter((r) => r.hits > 0)), closest: true };
}

/** The filter values that would return something, in display order. */
export function facets(index: Entry[]) {
  const formats = new Set(index.map((e) => e.design.format).filter(Boolean) as Format[]);
  const decades = new Set(index.map((e) => decadeOf(e.design.year)).filter(Boolean) as string[]);
  const colors = new Set(index.flatMap((e) => [...e.colors]));
  return { formats, decades: [...decades].sort(), colors };
}
