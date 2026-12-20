import { useState } from "react";
import { InlineCode } from "@ui/prose";
import MathFormula from "@ui/prose/MathFormula";
import { SlideDeck } from "@viz/slides";
import { RepressorGraph } from "./RepressorGraph";
import { HillSliders, SwitchRow } from "./chart";
import { getRepressorHillFunctionData } from "./helpers";

interface RepressorTutorialProps {
  initialRepressorBeta?: number;
  initialRepressorK?: number;
  initialRepressorN?: number;
}

export const RepressorTutorial = ({
  initialRepressorBeta = 20,
  initialRepressorK = 5,
  initialRepressorN = 1,
}: RepressorTutorialProps) => {
  const [repressorBeta, setRepressorBeta] = useState(initialRepressorBeta);
  const [repressorK, setRepressorK] = useState(initialRepressorK);
  const [repressorN, setRepressorN] = useState(initialRepressorN);
  const [showKIndicator, setShowKIndicator] = useState(false);

  const initialRepressorHillFunctionData = getRepressorHillFunctionData(
    initialRepressorBeta,
    initialRepressorK,
    initialRepressorN,
    0,
    20
  );
  const repressorHillFunctionData = getRepressorHillFunctionData(
    repressorBeta,
    repressorK,
    repressorN,
    0,
    20
  );

  const sliders = (
    <HillSliders
      beta={repressorBeta}
      onBeta={setRepressorBeta}
      K={repressorK}
      onK={setRepressorK}
      n={repressorN}
      onN={setRepressorN}
    />
  );

  const slides = [
    {
      text: (
        <>
          <p>
            When{" "}
            <InlineCode variant="medium">
              <MathFormula variant="small" tex="n" /> = 1
            </InlineCode>
            , the Hill function for a repressor gradually reduces as the
            concentration of <MathFormula variant="small" tex="X^*" />{" "}
            increases, starting at the maximal expression,{" "}
            <MathFormula variant="small" tex="\beta" />, and going to zero
            &mdash; the opposite of the activator Hill function.
          </p>
          <p className="mt-4">
            Just like with the activator, however, half maximal expression is
            found at <MathFormula variant="small" tex="X^* = K" />.
          </p>
        </>
      ),
      interactive: (
        <RepressorGraph
          repressorBeta={initialRepressorBeta}
          repressorK={initialRepressorK}
          repressorHillFunctionData={initialRepressorHillFunctionData}
          showKIndicator={showKIndicator}
        />
      ),
    },
    {
      text: (
        <>
          <p>
            Feel free to play around with the values for{" "}
            <MathFormula variant="small" tex="\beta" />,{" "}
            <MathFormula variant="small" tex="K" />, and{" "}
            <MathFormula variant="small" tex="n" /> to see how they affect the
            curve:
          </p>
          <SwitchRow
            label={
              <>
                Show <MathFormula variant="small" tex="K" /> indicator:
              </>
            }
            checked={showKIndicator}
            onCheckedChange={setShowKIndicator}
            className="mt-6"
          />
          {sliders}
        </>
      ),
      interactive: (
        <RepressorGraph
          repressorBeta={repressorBeta}
          repressorK={repressorK}
          repressorHillFunctionData={repressorHillFunctionData}
          showKIndicator={showKIndicator}
        />
      ),
    },
  ];

  return <SlideDeck slides={slides} />;
};
