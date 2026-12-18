/**
 * A damped spring as a CSS easing over `ms`. Below a damping of 1 it overshoots and settles; at 1 or more it glides in
 * without passing its end.
 */
export function springEasing(
  ms: number,
  damping = 0.8,
  stiffness = 10,
  steps = 48,
) {
  const wd = stiffness * Math.sqrt(Math.max(1e-6, 1 - damping ** 2));
  const glide = (t: number) =>
    1 - Math.exp(-stiffness * t) * (1 + stiffness * t);
  const at = (t: number) =>
    damping >= 1
      ? glide(t)
      : 1 -
        Math.exp(-damping * stiffness * t) *
          (Math.cos(wd * t) + ((damping * stiffness) / wd) * Math.sin(wd * t));
  const points = Array.from({ length: steps + 1 }, (_, i) =>
    at(((i / steps) * ms) / 1000).toFixed(4),
  );
  points[steps] = "1";
  return `linear(${points.join(", ")})`;
}

/** The spring where the browser can draw it, else an ease that lands without the bounce. */
export const springOr = (easing: string) =>
  typeof CSS !== "undefined" &&
  CSS.supports("transition-timing-function", easing)
    ? easing
    : "cubic-bezier(.22, 1, .36, 1)";

/** The visitor asked for reduced motion. False on the server. */
export const still = () =>
  typeof window !== "undefined" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;
