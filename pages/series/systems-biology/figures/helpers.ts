export type Point = { x: number; y: number };

type SampleRange = { min?: number; max?: number; step?: number };

export const sample = (
  fn: (x: number) => number,
  { min = 0, max = 20, step = 1 }: SampleRange = {}
): Point[] => {
  const points: Point[] = [];
  const steps = Math.round((max - min) / step);

  for (let i = 0; i <= steps; i++) {
    const x = min + i * step;
    points.push({ x, y: fn(x) });
  }

  return points;
};

const CURVE_STEP = 0.2;
const TRANSITION_SAMPLES = 24;

// A Hill curve's transition narrows as n grows — by n = 50 it is a near-vertical
// jump a fraction of K wide — so a step coarse enough for n = 1 renders it as a
// visible staircase. Resolve the 10–90% band instead, and divide the range
// evenly so the curve still ends exactly on `max`.
const hillStep = (K: number, n: number, min: number, max: number) => {
  const band = K * (9 ** (1 / n) - 9 ** (-1 / n));
  const target = Math.min(CURVE_STEP, band / TRANSITION_SAMPLES);
  return (max - min) / Math.ceil((max - min) / target);
};

// Sliders revisit the same parameter sets, and an n = 50 curve is ~700 points.
const hillCache = new Map<string, Point[]>();
const HILL_CACHE_SIZE = 200;

const cachedHill = (
  kind: "activator" | "repressor",
  beta: number,
  K: number,
  n: number,
  min: number,
  max: number
) => {
  const key = `${kind} ${beta} ${K} ${n} ${min} ${max}`;
  const hit = hillCache.get(key);
  if (hit) return hit;

  const top = (x: number) => (kind === "activator" ? x ** n : K ** n);
  const points = sample((x) => (beta * top(x)) / (K ** n + x ** n), {
    min,
    max,
    step: hillStep(K, n, min, max),
  });
  if (hillCache.size >= HILL_CACHE_SIZE) {
    hillCache.delete(hillCache.keys().next().value);
  }
  hillCache.set(key, points);
  return points;
};

export const getActivatorHillFunctionData = (
  beta = 10,
  K = 1,
  n = 1,
  min = 0,
  max = 20
) => cachedHill("activator", beta, K, n, min, max);

export const getRepressorHillFunctionData = (
  beta = 10,
  K = 1,
  n = 1,
  min = 0,
  max = 20
) => cachedHill("repressor", beta, K, n, min, max);

export type ResponseCurve = (
  t: number,
  alpha: number,
  steadyState: number
) => number;

export const accumulationCurve: ResponseCurve = (t, alpha, steadyState) =>
  steadyState * (1 - Math.exp(-alpha * t));

export const decayCurve: ResponseCurve = (t, alpha, steadyState) =>
  steadyState * Math.exp(-alpha * t);

export const responseTime = (alpha: number) => Math.log(2) / alpha;

export const getResponseCurveData = (
  curve: ResponseCurve,
  alpha: number,
  steadyState: number
) => sample((t) => curve(t, alpha, steadyState), { step: CURVE_STEP });

// dX/dt = β·θ(X < K) − αX from X = 0. Only reaches K when β > αK.
export const narCurve = (t: number, alpha: number, beta: number, K: number) =>
  Math.min((beta / alpha) * (1 - Math.exp(-alpha * t)), K);

export const narResponseTime = (K: number, beta: number, alpha: number) =>
  -Math.log(1 - (alpha * K) / (2 * beta)) / alpha;

export const getNarCurveData = (alpha: number, beta: number, K: number) =>
  sample((t) => narCurve(t, alpha, beta, K), { step: CURVE_STEP });

// Production at rate `beta` until it hits `steadyState`, flat thereafter.
export const rampToSteadyState = (steadyState: number, beta: number) =>
  sample((t) => Math.min(t * beta, steadyState), { max: 20, step: 0.1 });
