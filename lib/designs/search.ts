// Search over designs, small enough to run in the browser on every keystroke.
import { type ColorName, type Design, type Facts, type Format, awardRank, decadeOf, roundOf } from "./design";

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

export const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = (s: string) => fold(s).match(/[a-z0-9]+/g) ?? [];

/** What a search reads of a piece, besides its words. */
export type Findable = Facts & Pick<Design, "title" | "series" | "subject" | "year">;

/** The different words of a piece's tags and details, then of its longer text. */
export type SearchWords = [string, string];

const different = (texts: (string | null | undefined)[]) => [...new Set(words(texts.join(" ")))];

/** Leaves out any word that a field counting for more already holds, since only a word's best place scores. */
export function wordsOf(d: Design): SearchWords {
  const above = new Set(different([d.title, d.series, d.subject, d.publication, d.issue, d.competition, d.award, d.format, ...d.makers.map((m) => m.name)]));
  const tagged = different([...d.tags, ...d.details.map((x) => x.value)]).filter((w) => !above.has(w));
  for (const w of tagged) above.add(w);
  const rest = different([d.description, d.note, d.sourceText, ...d.details.map((x) => x.label)]).filter((w) => !above.has(w));
  return [tagged.sort().join(" "), rest.sort().join(" ")];
}

type Entry<T> = { design: T; fields: { weight: number; words: number[] }[]; colors: Set<ColorName> };

/**
 * Each different word is kept once and records point at it, so a term is compared with a few thousand words however
 * many pieces there are. `known` remembers the terms already compared: typing on only adds one.
 */
export type Index<T extends Findable = Findable> = { entries: Entry<T>[]; vocabulary: string[]; known: Map<string, Float32Array> };

export function buildIndex<T extends Findable>(designs: T[], wordsFor: (d: T) => SearchWords | undefined): Index<T> {
  const ids = new Map<string, number>();
  const idOf = (w: string) => ids.get(w) ?? (ids.set(w, ids.size), ids.size - 1);
  const entries = designs.map((d) => {
    const [tagged, rest] = wordsFor(d) ?? ["", ""];
    return {
      design: d,
      colors: new Set(d.colors),
      fields: [
        { weight: 10, text: d.title },
        { weight: 8, text: d.series },
        { weight: 8, text: d.makers.map((m) => m.name).join(" ") },
        { weight: 8, text: d.subject },
        { weight: 6, text: `${d.publication ?? ""} ${d.issue ?? ""} ${d.competition ?? ""} ${d.award ?? ""}` },
        { weight: 5, text: `${d.format ?? ""} ${tagged}` },
        { weight: 4, text: `${d.year ?? ""} ${decadeOf(d.year) ?? ""}` },
        { weight: 3, text: d.colors.join(" ") },
        { weight: 2, text: `${d.makers.map((m) => m.role ?? "").join(" ")} ${rest}` },
      ].map((f) => ({ weight: f.weight, words: [...new Set(words(f.text ?? ""))].map(idOf) })),
    };
  });
  return { entries, vocabulary: [...ids.keys()], known: new Map() };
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

function scoresFor(index: Pick<Index, "vocabulary" | "known">, term: string) {
  const held = index.known.get(term);
  if (held) return held;
  const scores = Float32Array.from(index.vocabulary, (w) => wordScore(term, w));
  index.known.set(term, scores);
  return scores;
}

function best(e: Pick<Entry<unknown>, "fields">, scores: Float32Array) {
  let top = 0;
  for (const f of e.fields) for (const id of f.words) if (scores[id] * f.weight > top) top = scores[id] * f.weight;
  return top;
}

/** A term and its synonyms, each a list of words that must all appear. */
function matcher(index: Pick<Index, "vocabulary" | "known">, term: string) {
  const ways = (SYNONYMS.find((g) => g.includes(term)) ?? [term]).map((s) => words(s).map((w) => scoresFor(index, w)));
  return (e: Pick<Entry<unknown>, "fields">) => Math.max(...ways.map((way) => Math.min(...way.map((scores) => best(e, scores)))));
}

/** Results that all come from one round of a competition read best in the order they placed. */
function byAward<T extends Findable>(designs: T[]) {
  const round = designs[0] && roundOf(designs[0]);
  if (!round || designs.some((d) => roundOf(d) !== round)) return designs;
  return [...designs].sort((a, b) => awardRank(a.award) - awardRank(b.award));
}

/** `closest` means nothing matched every word, so these match only some of them. */
export function search<T extends Findable>(index: Index<T>, f: Filters): { designs: T[]; closest: boolean } {
  const pool = index.entries.filter(
    (e) =>
      (!f.format || e.design.format === f.format) &&
      (!f.decade || decadeOf(e.design.year) === f.decade) &&
      (!f.color || e.colors.has(f.color)),
  );
  const terms = words(f.q).map((t) => matcher(index, t));
  if (terms.length === 0) return { designs: pool.map((e) => e.design), closest: false };
  const scored = pool.map((e) => {
    const scores = terms.map((match) => match(e));
    return { design: e.design, hits: scores.filter(Boolean).length, score: scores.reduce((a, b) => a + b, 0) };
  });
  const rank = (rows: typeof scored) => rows.sort((a, b) => b.hits - a.hits || b.score - a.score).map((r) => r.design);
  const all = scored.filter((r) => r.hits === terms.length);
  if (all.length) return { designs: byAward(rank(all)), closest: false };
  return { designs: rank(scored.filter((r) => r.hits > 0)), closest: true };
}

/** The filter values that would return something, in display order. */
export function facets({ entries: index }: Index) {
  const formats = new Set(index.map((e) => e.design.format).filter(Boolean) as Format[]);
  const decades = new Set(index.map((e) => decadeOf(e.design.year)).filter(Boolean) as string[]);
  const colors = new Set(index.flatMap((e) => [...e.colors]));
  return { formats, decades: [...decades].sort(), colors };
}
