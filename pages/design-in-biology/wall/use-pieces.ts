import { useEffect, useState } from "react";
import type { Piece } from "@lib/designs/design";

const RETRY_MS = 4000;
const NONE: Piece[] = [];

export type Pieces = { pieces: Piece[]; version: string };

/** The wall's tiles: as the page carried them, or fetched when it didn't. */
export function usePieces(seed: Pieces | null) {
  const [got, setGot] = useState<Pieces | null>(null);
  const [failed, setFailed] = useState(false);
  const needed = !seed && !got;

  useEffect(() => {
    if (!needed) return;
    let live = true;
    let retry: ReturnType<typeof setTimeout>;
    const load = async (again: boolean) => {
      try {
        const res = await fetch("/api/designs/pieces");
        if (!res.ok) throw new Error(String(res.status));
        const wall: Pieces = await res.json();
        if (live) setGot(wall);
      } catch {
        if (!live) return;
        if (again) retry = setTimeout(() => load(false), RETRY_MS);
        else setFailed(true);
      }
    };
    load(true);
    return () => {
      live = false;
      clearTimeout(retry);
    };
  }, [needed]);

  const wall = seed ?? got;
  return { pieces: wall?.pieces ?? NONE, version: wall?.version ?? null, loading: !wall && !failed, failed: !wall && failed };
}
