import { useState } from "react";
import { Chip, Tooltip, TooltipContent, TooltipTrigger } from "@ui/controls";
import {
  CHART,
  ChartFigure,
  ChartFrame,
  Dot,
  NOTE_FONT,
  P50,
  PLOT,
  px,
  py,
  SaturationCurve,
} from "./chart";
import { HB, PAPER } from "../palette";

// Each effector toggles its own curve against the fixed HbA baseline; P50 is
// read where a curve crosses the 50% line.

type ToggleKey = "acid" | "co2" | "bpg" | "hbf";
type Side = "above" | "below";

// Illustrative P50 magnitudes (mmHg), not one measured condition.
const FACTORS: {
  key: ToggleKey;
  label: string;
  p50: number;
  color: string;
  ink: string;
  side: Side;
  tip: string;
}[] = [
  { key: "acid", label: "acid", p50: 38, color: HB.acid.fill, ink: HB.acid.ink, side: "above", tip: "P₅₀ of 38 — releases more" },
  { key: "co2", label: "CO₂", p50: 34, color: HB.co2.fill, ink: HB.co2.ink, side: "below", tip: "P₅₀ of 34 — releases more" },
  { key: "bpg", label: "2,3-BPG", p50: 31, color: HB.bpg.fill, ink: HB.bpg.ink, side: "above", tip: "P₅₀ of 31 — releases more" },
  { key: "hbf", label: "fetal Hb", p50: 19, color: HB.fetalHb.fill, ink: HB.fetalHb.ink, side: "below", tip: "P₅₀ of 19 — holds tighter" },
];

// Neighbouring P50s sit a few mmHg apart, so their numbers alternate sides of the line.
function P50Label({ p50, ink, side }: { p50: number; ink: string; side: Side }) {
  return (
    <text
      x={px(p50)}
      y={py(0.5) + (side === "above" ? -8 : 8)}
      fill={ink}
      stroke={PAPER}
      strokeWidth={3}
      paintOrder="stroke"
      style={NOTE_FONT}
      textAnchor="middle"
      dominantBaseline={side === "above" ? "auto" : "hanging"}
    >
      {p50}
    </text>
  );
}

export default function AffinityShiftFigure({ className }: { className?: string }) {
  const [on, setOn] = useState<Record<ToggleKey, boolean>>({
    acid: false,
    co2: false,
    bpg: true,
    hbf: false,
  });
  const active = FACTORS.filter((f) => on[f.key]);

  return (
    <ChartFigure
      id="shift"
      height={210}
      className={className}
      title="Tuning hemoglobin's oxygen affinity"
      desc="The baseline normal-hemoglobin saturation curve with optional comparison curves for acid, carbon dioxide, 2,3-BPG and fetal hemoglobin. Each shifts the curve left or right; the pressure at which it crosses 50% saturation (P50) marks its affinity."
      below={
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Tooltip delayDuration={150}>
            <TooltipTrigger asChild>
              <span className="inline-flex cursor-default items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-slate-500">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CHART.curve }} />
                normal HbA
              </span>
            </TooltipTrigger>
            <TooltipContent>P₅₀ of {P50} — the resting set point</TooltipContent>
          </Tooltip>
          {FACTORS.map((f) => (
            <Tooltip key={f.key} delayDuration={150}>
              <TooltipTrigger asChild>
                <Chip
                  pressed={on[f.key]}
                  onPressedChange={(pressed) => setOn((s) => ({ ...s, [f.key]: pressed }))}
                  color={f.color}
                >
                  {f.label}
                </Chip>
              </TooltipTrigger>
              <TooltipContent>{f.tip}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      }
    >
      <ChartFrame />

      <text x={PLOT.X0 + 6} y={py(0.5) - 5} fill={CHART.tick} style={NOTE_FONT} textAnchor="start">
        P₅₀
      </text>

      <SaturationCurve p50={P50} />
      {active.map((f) => (
        <SaturationCurve key={f.key} p50={f.p50} stroke={f.color} width={2} />
      ))}

      <Dot x={px(P50)} y={py(0.5)} r={3.5} fill={CHART.curve} />
      {active.map((f) => (
        <Dot key={f.key} x={px(f.p50)} y={py(0.5)} r={3.5} fill={f.color} />
      ))}
      <P50Label p50={P50} ink={CHART.curve} side="below" />
      {active.map((f) => (
        <P50Label key={f.key} p50={f.p50} ink={f.ink} side={f.side} />
      ))}
    </ChartFigure>
  );
}
