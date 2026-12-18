// What one page leaves for the wall to pick up within a visit: no React, so the homepage and the wall can share it.

/** Widest file decoded so far, per image, so a tile already seen starts sharp instead of from its flat colour. */
export const decoded = new Map<string, number>();

export type Arrival = { x: number; y: number; wide: boolean };

let arrival: Arrival | null = null;

/** The homepage's window is opening into the wall: where the wall's camera starts, so the swap is invisible. */
export const arriveAt = (a: Arrival) => {
  arrival = a;
};

export const takeArrival = () => {
  const a = arrival;
  arrival = null;
  return a;
};
