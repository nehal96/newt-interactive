// The reader's own alignment of the globin fragment, shared by the demo's figures.
import { useCallback, useSyncExternalStore } from "react";
import { atOffset, scoreOf, type Alignment } from "../../core/alignment";
import { PUZZLES } from "../../core/puzzles";

export const PAIR = PUZZLES.globinFree;

const START = atOffset(PAIR.top, PAIR.bottom, 0);
let current: Alignment = START;
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

const set = (al: Alignment) => {
  current = al;
  listeners.forEach((fn) => fn());
};

export function useAttempt() {
  const al = useSyncExternalStore(
    subscribe,
    () => current,
    () => START
  );
  return { al, setAl: useCallback(set, []), matches: scoreOf(al, 0).matches };
}
