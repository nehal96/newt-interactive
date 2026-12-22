import { useRef } from "react";
import { PLOT, PLOTS, type Tone } from "@lib/plots";
import type { Motif } from "@lib/motifs";
import { usePlayed } from "@hooks/use-played";

const STROKE: Record<Tone, string> = {
  ink: "stroke-ink-900",
  pale: "stroke-paper",
  pen: "stroke-pen",
};
const FILL: Record<Tone, string> = {
  ink: "fill-ink-900",
  pale: "fill-paper",
  pen: "fill-pen",
};

/** A piece's plotter drawing. It plays while `on`. */
export default function PlotArt({
  motif,
  on,
  part,
  className,
}: {
  motif: Motif;
  on: boolean;
  part?: number;
  className?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const p = usePlayed(ref, on);

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${PLOT.w} ${PLOT.h}`}
      aria-hidden
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PLOTS[motif]?.({ p, part }).map((mark, i) => (
        <path
          key={i}
          d={mark.d}
          className={mark.w ? STROKE[mark.tone] : FILL[mark.tone]}
          strokeWidth={mark.w}
          vectorEffect="non-scaling-stroke"
          opacity={mark.opacity}
        />
      ))}
    </svg>
  );
}
