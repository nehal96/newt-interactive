import { type CSSProperties, type ReactNode, useRef } from "react";
import { Figure } from "@ui/layout";
import { scaledFont, useTextScale } from "@viz/chart";
import { HB, NEUTRAL } from "../palette";

// The cooperativity figures' shared Hill model, plot box and axes.

// ---- model ------------------------------------------------------------------
// Hill equation, saturation as a fraction 0–1. P50 ≈ 26 mmHg (2,3-BPG sets it)
// and n ≈ 2.9 reproduce the essay's anchor numbers (20→32%, 40→~77%, 95→98%).
// p50/n are overridable so the shift figure can draw left/right-shifted curves.
export const P50 = 26;
export const N_HILL = 2.9;
export const saturation = (p: number, p50 = P50, n = N_HILL) =>
  p <= 0 ? 0 : p ** n / (p50 ** n + p ** n);

// ---- plot geometry (SVG user units; shared viewBox width is 440) ------------
// Each figure owns its own <svg> height (some have a population row below), but
// the plot box itself is identical across all of them.
export const PLOT = { X0: 42, X1: 424, YT: 28, YB: 168, PMAX: 100 };
export const px = (p: number) => PLOT.X0 + (p / PLOT.PMAX) * (PLOT.X1 - PLOT.X0);
export const py = (s: number) => PLOT.YB - s * (PLOT.YB - PLOT.YT); // s is a fraction 0–1

export const CHART = {
  curve: NEUTRAL.curve, // slate-700 — calm; orange is reserved for oxygen
  axis: NEUTRAL.axis, // slate-300
  grid: NEUTRAL.grid,
  tick: NEUTRAL.tick, // slate-400
  molBg: NEUTRAL.molBg,
  empty: NEUTRAL.empty, // empty seat ring
};
export const OXYGEN = HB.oxygen.fill;

const VIEW_W = 440;
export const TICK_FONT = scaledFont(11);
export const NOTE_FONT = scaledFont(10);
// Text under the axis grows downward with its scale, so it clears the axis.
const underAxis = (size: number, drop = size): CSSProperties => ({
  ...scaledFont(size),
  transform: "translateY(calc((var(--text-scale, 1) - 1) * " + drop + "px))",
});

// An SVG path for the saturation curve at a given p50/n.
export function curvePath(p50 = P50, n = N_HILL, step = 2) {
  let d = "";
  for (let p = 0; p <= PLOT.PMAX; p += step)
    d += `${p === 0 ? "M" : "L"}${px(p).toFixed(1)},${py(saturation(p, p50, n)).toFixed(1)}`;
  return d;
}

// ---- axes -------------------------------------------------------------------
// Renders gridlines, axes, ticks and labels as bare SVG elements, to be dropped
// into a figure's own <svg>. No gridline is drawn at 100% by default — it only
// adds noise at the top of the plot.
const DEFAULT_Y_LABELS: [number, string][] = [
  [0, "0"],
  [0.5, "50"],
  [1, "100"],
];

export function ChartFrame({
  yGrid = [0, 0.5],
  yLabels = DEFAULT_Y_LABELS,
  xTicks = [0, 20, 40, 60, 80, 100],
  xLabel = "oxygen pressure (mmHg) →",
  yLabel = "% sat",
}: {
  yGrid?: number[];
  yLabels?: [number, string][];
  xTicks?: number[];
  xLabel?: string;
  yLabel?: string;
}) {
  const { X0, X1, YT, YB } = PLOT;
  return (
    <>
      {yGrid.map((s) => (
        <line key={`grid-${s}`} x1={X0} y1={py(s)} x2={X1} y2={py(s)} stroke={CHART.grid} strokeWidth={1} strokeDasharray="3 4" />
      ))}
      <line x1={X0} y1={YB} x2={X1} y2={YB} stroke={CHART.axis} strokeWidth={1} />
      <line x1={X0} y1={YT} x2={X0} y2={YB} stroke={CHART.axis} strokeWidth={1} />
      {yLabels.map(([s, label]) => (
        <text key={`ylab-${label}`} x={X0 - 7} y={py(s)} fill={CHART.tick} style={TICK_FONT} textAnchor="end" dominantBaseline="central">
          {label}
        </text>
      ))}
      <text x={X0 - 7} y={15} fill={CHART.tick} style={TICK_FONT} textAnchor="end">
        {yLabel}
      </text>
      {xTicks.map((t) => (
        <text key={`xtick-${t}`} x={px(t)} y={YB + 16} fill={CHART.tick} style={underAxis(11)} textAnchor="middle">
          {t}
        </text>
      ))}
      <text x={(X0 + X1) / 2} y={203} fill={CHART.tick} style={underAxis(11, 22)} textAnchor="middle">
        {xLabel}
      </text>
    </>
  );
}

// The figure shell: an accessible <svg>, then `below` (controls, legend, caption).
export function ChartFigure({
  id,
  height,
  title,
  desc,
  below,
  className,
  children,
}: {
  /** a11y id stem; the <title>/<desc> become `${id}-title`/`${id}-desc`. */
  id: string;
  height: number;
  title: string;
  desc: string;
  below?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const textScale = useTextScale(ref, VIEW_W);
  return (
    <Figure className={className}>
      <div className="w-full px-0 py-3 sm:px-3">
        <svg
          ref={ref}
          viewBox={`0 0 ${VIEW_W} ${height}`}
          className="block h-auto w-full"
          style={{ "--text-scale": textScale, overflow: "visible" } as CSSProperties}
          role="img"
          aria-labelledby={`${id}-title ${id}-desc`}
          fontFamily="inherit"
        >
          <title id={`${id}-title`}>{title}</title>
          <desc id={`${id}-desc`}>{desc}</desc>
          {children}
        </svg>
      </div>
      {below}
    </Figure>
  );
}

// The saturation curve as an SVG <path> at a given p50/n. Defaults to the
// baseline HbA curve in the calm slate; the shift figure passes a color and a
// thinner width for its comparison curves.
export function SaturationCurve({
  p50,
  n,
  stroke = CHART.curve,
  width = 2.5,
}: {
  p50?: number;
  n?: number;
  stroke?: string;
  width?: number;
}) {
  return (
    <path
      d={curvePath(p50, n)}
      fill="none"
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

// A filled marker dot with a white halo — the oxygen operating points and the
// P50 crossings. Defaults to r=4.5 (the operating-point size).
export function Dot({
  x,
  y,
  r = 4.5,
  fill,
}: {
  x: number;
  y: number;
  r?: number;
  fill: string;
}) {
  return <circle cx={x} cy={y} r={r} fill={fill} stroke="#fff" strokeWidth={1.5} />;
}
