import { useState } from "react";
import { Popover } from "@ui/controls";
import { InlineCode } from "@ui/prose";
import MathFormula from "@ui/prose/MathFormula";
import { SlideDeck } from "@viz/slides";
import { getActivatorHillFunctionData } from "./helpers";
import { ActivatorGraph } from "./ActivatorGraph";
import { HillSliders, SwitchRow } from "./chart";

interface ActivatorTutorialProps {
  initialActivatorBeta?: number;
  initialActivatorK?: number;
  initialActivatorN?: number;
}

const EquationPopoverContent = () => (
  <div className="flex flex-col text-md w-[350px]">
    <p className="mb-3">we have:</p>
    <div>
      <MathFormula
        variant="small"
        className="ml-6"
        tex="f(X^*) = \beta\dfrac{X^{*n}}{K^{n} + X^{*n}}"
      />
      , where <MathFormula variant="small" tex="X^* = K" />
    </div>
    <p className="mt-6 mb-3">so:</p>
    <MathFormula
      variant="small"
      className="ml-6"
      tex="f(K) = \beta\dfrac{K^{n}}{K^{n} + K^{n}}"
    />
    <MathFormula
      className="ml-6 mt-3"
      variant="small"
      tex="f(K) = \beta\dfrac{\cancel{K^{n}}}{2\cancel{K^{n}}}"
    />
    <MathFormula
      variant="small"
      className="ml-6 mt-3"
      tex="f(K) = \dfrac{\beta}{2}"
    />
  </div>
);

export const ActivatorTutorial = ({
  initialActivatorBeta = 20,
  initialActivatorK = 5,
  initialActivatorN = 1,
}: ActivatorTutorialProps) => {
  const [activatorBeta, setActivatorBeta] = useState(initialActivatorBeta);
  const [activatorK, setActivatorK] = useState(initialActivatorK);
  const [activatorN, setActivatorN] = useState(initialActivatorN);

  const [showKIndicator, setShowKIndicator] = useState(true);

  const initialActivatorHillFunctionData = getActivatorHillFunctionData(
    initialActivatorBeta,
    initialActivatorK,
    initialActivatorN,
    0,
    20
  );
  const activatorHillFunctionData = getActivatorHillFunctionData(
    activatorBeta,
    activatorK,
    activatorN,
    0,
    20
  );

  const sliders = (
    <HillSliders
      beta={activatorBeta}
      onBeta={setActivatorBeta}
      K={activatorK}
      onK={setActivatorK}
      n={activatorN}
      onN={setActivatorN}
    />
  );

  const slides = [
    {
      text: (
        <>
          <p className="mb-4">
            When{" "}
            <InlineCode variant="medium">
              <MathFormula variant="small" tex="n = 1" />
            </InlineCode>{" "}
            the curve looks something like this &mdash; a quick ascent, and then
            a gradual tapering off when the concentration gets very high,
            trending towards <MathFormula variant="small" tex="\beta" />.
          </p>
          <p>
            The Hill function gets saturated at high levels of{" "}
            <MathFormula variant="small" tex="X^*" />, so more{" "}
            <MathFormula variant="small" tex="X^*" /> leads to less and less
            additional proteins until it levels off at the maximum.
          </p>
        </>
      ),
      interactive: (
        <ActivatorGraph
          activatorBeta={initialActivatorBeta}
          activatorK={initialActivatorK}
          activatorHillFunctionData={initialActivatorHillFunctionData}
        />
      ),
    },
    {
      text: (
        <>
          <p className="mb-4">
            Changing{" "}
            <InlineCode variant="medium">
              <MathFormula variant="small" tex="n" />
            </InlineCode>{" "}
            changes the shape of the curve. As it goes from 2 and then to 4, it
            gets more of an S-shape &mdash; a shape that comes with some
            interesting properties that we’ll explore in future posts.
          </p>
          <p>
            Notice also that there’s a steeper ascent, albeit with a little
            delay, and maximal activity{" "}
            <MathFormula variant="small" tex="\beta" /> is reached quicker.
          </p>
        </>
      ),
      interactive: (
        <ActivatorGraph
          activatorBeta={initialActivatorBeta}
          activatorK={initialActivatorK}
          activatorHillFunctionData={initialActivatorHillFunctionData}
          showNComparisonCurves
        />
      ),
    },
    {
      text: (
        <>
          <p>
            Play around with the values for{" "}
            <MathFormula variant="small" tex="\beta" />,{" "}
            <MathFormula variant="small" tex="K" />, and{" "}
            <MathFormula variant="small" tex="n" /> and see how it changes the
            curve.
          </p>
          {sliders}
        </>
      ),
      interactive: (
        <ActivatorGraph
          activatorBeta={activatorBeta}
          activatorK={activatorK}
          activatorHillFunctionData={activatorHillFunctionData}
        />
      ),
    },
    {
      text: (
        <>
          <p>
            You might notice, either from the curve or the{" "}
            <Popover
              trigger={
                <button
                  type="button"
                  className="underline decoration-indigo-500 decoration-2 underline-offset-[3px] hover:bg-indigo-100"
                >
                  equation
                </button>
              }
              content={<EquationPopoverContent />}
              side="top"
              triggerOnHover={true}
            />
            , that half the maximal promoter activity,{" "}
            <MathFormula variant="small" tex="\beta / 2" />, occurs when{" "}
            <MathFormula variant="small" tex="X^* = K" />. (This halfway value
            will play an important role when we look at{" "}
            <strong>response time</strong> in the next post in the series).
          </p>
          <SwitchRow
            label={
              <>
                Show <MathFormula variant="small" tex="K" /> indicator:
              </>
            }
            checked={showKIndicator}
            onCheckedChange={setShowKIndicator}
          />
          {sliders}
        </>
      ),
      interactive: (
        <ActivatorGraph
          activatorBeta={activatorBeta}
          activatorK={activatorK}
          activatorHillFunctionData={activatorHillFunctionData}
          showKIndicator={showKIndicator}
        />
      ),
    },
  ];

  return <SlideDeck slides={slides} />;
};
