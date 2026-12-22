// What the wall fetches once it is up: facts for every piece, words when someone searches, a full record when a card opens.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Design, Facts, Piece } from "@lib/designs/design";
import type { SearchWords } from "@lib/designs/search";

const RETRY_MS = 4000;

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** `settled` turns true when it arrives or the first try fails, so nothing waits for it for ever. */
function useFetched<T>(url: string | null, onArrive?: () => void) {
  const [got, setGot] = useState<{ url: string; data: T }>();
  const [tried, setTried] = useState<string | null>(null);
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  const data = url && got?.url === url ? got.data : undefined;
  const needed = data ? null : url;

  useEffect(() => {
    if (!needed) return;
    let live = true;
    let retry: ReturnType<typeof setTimeout>;
    const load = async (again: boolean) => {
      try {
        const data = await get<T>(needed);
        if (!live) return;
        arrive.current?.();
        setGot({ url: needed, data });
      } catch {
        if (live && again) retry = setTimeout(() => load(false), RETRY_MS);
      }
      if (live) setTried(needed);
    };
    load(true);
    return () => {
      live = false;
      clearTimeout(retry);
    };
  }, [needed]);

  return { data, settled: Boolean(data) || (url !== null && tried === url) };
}

export type Listed = Omit<Piece, "issue"> & Facts;

/** Every piece with its facts, in the wall's order. */
export function useFacts(pieces: Piece[], version: string | null) {
  const { data, settled } = useFetched<Facts[]>(version && `/api/designs/facts?v=${version}`);
  const facts = useMemo(() => data && new Map(data.map((f) => [f.slug, f])), [data]);
  const listed = useMemo(
    () =>
      facts &&
      pieces.flatMap((p): Listed[] => {
        const f = facts.get(p.slug);
        return f ? [{ ...p, ...f }] : [];
      }),
    [facts, pieces],
  );
  return { facts, listed, settled };
}

/** Stays fetched once it has been wanted. `onArrive` runs just before the results they bring. */
export function useWords(version: string | null, wanted: boolean, onArrive: () => void) {
  const asked = useRef(false);
  if (wanted) asked.current = true;
  return useFetched<Record<string, SearchWords>>(version && asked.current ? `/api/designs/words?v=${version}` : null, onArrive);
}

const recordUrl = (slug: string, version: string) => `/api/designs/details?slug=${encodeURIComponent(slug)}&v=${version}`;

const records = new Map<string, Design>();
const coming = new Map<string, Promise<void>>();

/** Fetches a piece's record, at most once a visit. A failed try is forgotten, so opening the piece again tries again. */
export function fetchRecord(slug: string, version: string) {
  const url = recordUrl(slug, version);
  if (records.has(url)) return Promise.resolve();
  const held = coming.get(url);
  if (held) return held;
  const now = get<Design>(url)
    .then((d) => void records.set(url, d))
    .finally(() => coming.delete(url));
  coming.set(url, now);
  return now;
}

/** `failed` means the card should make do with what is already known. */
export function useRecord(slug: string | null, version: string | null) {
  const [, setArrived] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const url = slug && version ? recordUrl(slug, version) : null;
  useEffect(() => {
    if (!slug || !version) return;
    const url = recordUrl(slug, version);
    if (records.has(url)) return;
    let live = true;
    setFailed(undefined);
    fetchRecord(slug, version).then(
      () => live && setArrived(url),
      () => live && setFailed(url),
    );
    return () => {
      live = false;
    };
  }, [slug, version]);
  return { record: url ? (records.get(url) ?? null) : null, failed: url !== null && failed === url };
}
