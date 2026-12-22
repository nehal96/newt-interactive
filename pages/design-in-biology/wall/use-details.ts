import { useEffect, useMemo, useState } from "react";
import type { Design, Piece } from "@lib/designs/design";

const RETRY_MS = 4000;

/**
 * The full records, fetched once the wall is up and kept in its order. `settled` turns true when they arrive or
 * the first try fails, so nothing waits for them for ever.
 */
export function useDetails(pieces: Piece[], version: string | null) {
  const [got, setGot] = useState<Map<string, Design>>();
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!version) return;
    let live = true;
    let retry: ReturnType<typeof setTimeout>;
    const load = async (again: boolean) => {
      try {
        const res = await fetch(`/api/designs/details?v=${version}`);
        if (!res.ok) throw new Error(String(res.status));
        const designs: Design[] = await res.json();
        if (live) setGot(new Map(designs.map((d) => [d.slug, d])));
      } catch {
        if (live && again) retry = setTimeout(() => load(false), RETRY_MS);
      }
      if (live) setSettled(true);
    };
    load(true);
    return () => {
      live = false;
      clearTimeout(retry);
    };
  }, [version]);

  const designs = useMemo(() => got && pieces.flatMap((p) => got.get(p.slug) ?? []), [got, pieces]);
  return { details: got, designs, settled };
}
