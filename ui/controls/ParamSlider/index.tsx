import { type ReactNode } from "react";
import { cn } from "@lib/utils";
import { Slider } from "../Slider";

/** A labelled parameter slider: "β: 20.00" above the track. */
export function ParamSlider({
  label,
  name,
  value,
  onChange,
  min,
  max,
  step,
  format = (v) => v.toFixed(2),
  hint,
  className,
}: {
  /** What the reader sees, usually a <MathFormula>. */
  label: ReactNode;
  /** What a screen reader hears, e.g. "β, maximal promoter activity". */
  name: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  /** A quiet note at the right of the label row, such as the current maximum. */
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mt-4", className)}>
      <div className="mb-1.5 flex items-baseline justify-between gap-4">
        <div aria-hidden className="font-medium">
          {label}: <span className="tabular-nums">{format(value)}</span>
        </div>
        {hint && <span className="text-xs text-slate-500">{hint}</span>}
      </div>
      <Slider
        value={[value]}
        onValueChange={([next]) => onChange(next)}
        min={min}
        max={max}
        step={step}
        label={name}
        valueText={`${name}: ${format(value)}`}
      />
    </div>
  );
}
