import { useState } from "react";
import { Segmented } from "@ui/controls";
import { Figure } from "@ui/layout";
import {
  FixedHalf,
  MobileHalf,
  rotorTransform,
  TwoFoldAxis,
  useSwitchTween,
  VIEWBOX,
} from "../quaternary/TRSwitchFigure";
import { HB } from "../palette";

// The 2,3-BPG doorstop in the T↔R switch's 2D language: bound, it props the
// cavity open (T); removed, the α₂β₂ half swings in (R).

const BPG = {
  fill: HB.bpg.fill, // yellow — distinct from the blue/magenta subunits, O₂ & the β-chain green
  rim: HB.bpg.rim!,
  label: HB.bpg.ink, // dark amber — readable on the light yellow body
};

const CAPTION: Record<"in" | "out", string> = {
  in: "2,3-BPG wedged in the central cavity props the tense (T) state open — low O₂ affinity, so oxygen is released to the tissue.",
  out: "With 2,3-BPG removed, hemoglobin is free to relax to R — the cavity pinches shut and affinity climbs, holding oxygen.",
};

export default function BpgDoorstopFigure({ className }: { className?: string }) {
  const [bound, setBound] = useState(true);
  const s = useSwitchTween(bound); // 1 = T (bound), 0 = R (free)
  const o2 = 1 - s; // oxygen-bound opacity, 0 in T → 1 in R
  // The doorstop fades and lifts up out of the cavity as BPG leaves.
  const doorstopT = `translate(0 ${(-(1 - s) * 46).toFixed(1)})`;

  return (
    <Figure className={className} caption={CAPTION[bound ? "in" : "out"]}>
      <div className="w-full p-2">
        <svg
          viewBox={VIEWBOX}
          className="block h-auto w-full"
          role="img"
          aria-labelledby="bpg-title bpg-desc"
          fontFamily="inherit"
        >
          <title id="bpg-title">The 2,3-BPG doorstop</title>
          <desc id="bpg-desc">
            Hemoglobin drawn as four subunits around a central cavity. A
            negatively charged 2,3-BPG molecule wedges into the cavity in the
            tense state and props it open; removing it lets the α₂β₂ half rotate
            inward to the relaxed state, pinching the cavity shut.
          </desc>

          <TwoFoldAxis />
          <FixedHalf o2={o2} />

          {/* The doorstop sits in the cavity between the halves — drawn before
              the rotating half so that half slides over it as the cavity shuts. */}
          <g opacity={s} transform={doorstopT}>
            {/* BPG body */}
            <rect x={316} y={205} width={48} height={28} rx={11} fill={BPG.fill} stroke={BPG.rim} strokeWidth={1.5} />
            <text x={340} y={222} fill={BPG.label} fontSize={9.5} textAnchor="middle" fontWeight={600}>2,3-BPG</text>
          </g>

          <MobileHalf o2={o2} transform={rotorTransform(s)} />
        </svg>
      </div>

      <div className="mt-4 flex justify-center">
        <Segmented
          label="2,3-BPG"
          value={bound ? "in" : "out"}
          onValueChange={(value) => setBound(value === "in")}
          options={[
            { value: "in", label: "2,3-BPG bound · tense (T)" },
            { value: "out", label: "Removed · relaxed (R)" },
          ]}
        />
      </div>
    </Figure>
  );
}
