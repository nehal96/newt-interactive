import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  Slider,
} from "@ui/controls";
import { InlineCode } from "@ui/prose/Code";
import MathFormula from "@ui/prose/MathFormula";
import { SlideDeck } from "@viz/slides";
import { VisuallyHidden } from "radix-ui";
import { cn } from "@lib/utils";
import { Axes, CURVE, Curve, Guide, Plot, scaleFor, Sub, type Tick } from "./chart";
import {
  accumulationCurve,
  getNarCurveData,
  getResponseCurveData,
  narResponseTime,
  responseTime,
} from "./helpers";

const calculateTHalfNAR = narResponseTime;
const calculateTHalfSimpleReg = responseTime;

type NegativeAutoregResponseTimeComparisonChartProps = {
  steadyState?: number;
  betaNAR?: number;
  alphaSimpleReg?: number;
  tHalfNAR?: number;
  tHalfSimpleReg?: number;
  showResponseTime?: boolean;
};

const SCALE = scaleFor(20, 210);

const ExactRatioSheet = () => (
  <Sheet>
    <SheetTrigger asChild>
      <button
        type="button"
        className="underline decoration-indigo-500 decoration-2 underline-offset-[3px] hover:bg-indigo-100"
      >
        the exact ratio
      </button>
    </SheetTrigger>
    <SheetContent>
      <VisuallyHidden.Root>
        <SheetTitle>The exact response time ratio</SheetTitle>
      </VisuallyHidden.Root>
      <div className="flex flex-col text-sm">
        <p className="mb-3">
          the straight line <MathFormula variant="small" tex="X \approx \beta t" />{" "}
          ignores removal. Keeping it in, production runs at full speed until{" "}
          <MathFormula variant="small" tex="X" /> reaches{" "}
          <MathFormula variant="small" tex="K" />:
        </p>
        <MathFormula
          variant="small"
          className="ml-6"
          tex="\dfrac{dX}{dt} = \beta_{NAR} - \alpha X \qquad \text{while} \thickspace X < K"
        />
        <p className="mt-6 mb-3">
          solving it the same way as simple regulation, starting from{" "}
          <MathFormula variant="small" tex="X = 0" />:
        </p>
        <MathFormula
          variant="small"
          className="ml-6"
          tex="X(t) = \dfrac{\beta_{NAR}}{\alpha} \left(1 - e^{-\alpha t}\right)"
        />
        <p className="mt-6 mb-3">
          the response time is when <MathFormula variant="small" tex="X" />{" "}
          reaches half its steady state, <MathFormula variant="small" tex="K/2" />:
        </p>
        <MathFormula
          variant="small"
          className="ml-6"
          tex="\dfrac{K}{2} = \dfrac{\beta_{NAR}}{\alpha} \left(1 - e^{-\alpha T_{1/2_{NAR}}}\right)"
        />
        <p className="mt-6 mb-3">
          solving for <MathFormula variant="small" tex="T_{1/2_{NAR}}" />:
        </p>
        <MathFormula
          variant="small"
          className="ml-6"
          tex="T_{1/2_{NAR}} = -\dfrac{1}{\alpha} \ln\left(1 - \dfrac{\alpha K}{2\beta_{NAR}}\right)"
        />
        <p className="mt-6 mb-3">
          in the controlled comparison,{" "}
          <MathFormula variant="small" tex="\alpha K = \beta_{simple}" />.
          Dividing{" "}
          <MathFormula
            variant="small"
            tex="T_{1/2_{simple}} = \ln(2)/\alpha"
          />{" "}
          by it, the <MathFormula variant="small" tex="\alpha" />s cancel:
        </p>
        <MathFormula
          variant="small"
          className="self-center outline outline-indigo-500 py-2 px-4"
          tex="\text{ratio} = \dfrac{\ln(2)}{-\ln\left(1 - \dfrac{\beta_{simple}}{2\beta_{NAR}}\right)}"
        />
        <p className="mt-6">
          When the two promoters match, the log is{" "}
          <MathFormula variant="small" tex="\ln(1/2) = -\ln(2)" />, so the
          ratio is 1 and the curves are the same. When{" "}
          <MathFormula variant="small" tex="\beta_{NAR}" /> is much bigger,
          the fraction inside the log is small, and{" "}
          <MathFormula variant="small" tex="-\ln(1 - x) \approx x" /> for
          small <MathFormula variant="small" tex="x" />. That turns the ratio
          into the simpler{" "}
          <MathFormula
            variant="small"
            tex="2\ln(2) \cdot \beta_{NAR} / \beta_{simple}"
          />
          , and the response time into the{" "}
          <MathFormula variant="small" tex="K / 2\beta_{NAR}" /> from before.
        </p>
      </div>
    </SheetContent>
  </Sheet>
);

const Xst = <Sub base="X" sub="st" />;
const XstHalf = <Sub base="X" sub="st" after="/2" />;

export const NegativeAutoregResponseTimeComparisonChart = ({
  steadyState = 100,
  betaNAR = 12,
  alphaSimpleReg = 0.25,
  tHalfNAR = 10,
  tHalfSimpleReg = 4,
  showResponseTime = false,
}: NegativeAutoregResponseTimeComparisonChartProps) => {
  const xTicks: Tick[] = showResponseTime
    ? [
        [tHalfNAR, <Sub key="n" base="T" sub="n" />],
        [tHalfSimpleReg, <Sub key="s" base="T" sub="s" />],
      ]
    : [];
  const yTicks: Tick[] = showResponseTime
    ? [
        [steadyState, Xst],
        [steadyState / 2, XstHalf],
      ]
    : [[steadyState, Xst]];

  return (
    <Plot
      title="Negative autoregulation against simple regulation"
      desc={`Both curves rising to the same steady state, with removal rate ${alphaSimpleReg}. Negative autoregulation is produced at ${betaNAR} per unit time until it reaches K, and reaches half its steady state at ${tHalfNAR.toFixed(2)}; simple regulation reaches half at ${tHalfSimpleReg.toFixed(2)}.`}
    >
      <Axes scale={SCALE} xLabel="time" xTicks={xTicks} yTicks={yTicks} />
      <Curve
        points={getResponseCurveData(
          accumulationCurve,
          alphaSimpleReg,
          steadyState
        )}
        scale={SCALE}
        stroke={CURVE.comparison}
        width={2}
      />
      <Curve
        points={getNarCurveData(alphaSimpleReg, betaNAR, steadyState)}
        scale={SCALE}
        stroke={CURVE.response}
        width={2}
      />
      {showResponseTime && (
        <>
          <Guide
            from={[0, steadyState / 2]}
            to={[tHalfSimpleReg, steadyState / 2]}
            scale={SCALE}
          />
          <Guide
            from={[tHalfNAR, steadyState / 2]}
            to={[tHalfNAR, 0]}
            scale={SCALE}
          />
          <Guide
            from={[tHalfSimpleReg, steadyState / 2]}
            to={[tHalfSimpleReg, 0]}
            scale={SCALE}
          />
        </>
      )}
    </Plot>
  );
};

// Each slide group drives the chart from its own parameter set; `free` sets the
// steady state directly, the others derive it from beta/alpha.
const useParams = <T extends Record<string, number>>(initial: T) => {
  const [params, setParams] = useState(initial);
  const set = (key: keyof T) => (values: number[]) =>
    setParams((current) => ({ ...current, [key]: values[0] }));

  return [params, set] as const;
};

export const NegativeAutoregResponseTimeComparisonTutorial = () => {
  const [free, setFree] = useParams({
    betaNAR: 30,
    alphaSimpleReg: 0.1,
    K: 130,
  });
  const [matched, setMatched] = useParams({
    betaSimpleReg: 12,
    alphaSimpleReg: 0.12,
    betaNAR: 24,
  });
  const [combined, setCombined] = useParams({
    betaSimpleReg: 12,
    alphaSimpleReg: 0.1,
    betaNAR: 24,
  });

  const freeChart = {
    steadyState: free.K,
    betaNAR: free.betaNAR,
    alphaSimpleReg: free.alphaSimpleReg,
    tHalfNAR: calculateTHalfNAR(free.K, free.betaNAR, free.alphaSimpleReg),
    tHalfSimpleReg: calculateTHalfSimpleReg(free.alphaSimpleReg),
  };

  // Below β_simple, NAR never reaches K and the steady states differ.
  const matchedBetaNAR = Math.max(matched.betaNAR, matched.betaSimpleReg);
  const matchedK = matched.betaSimpleReg / matched.alphaSimpleReg;
  const matchedChart = {
    steadyState: matchedK,
    betaNAR: matchedBetaNAR,
    alphaSimpleReg: matched.alphaSimpleReg,
    tHalfNAR: calculateTHalfNAR(
      matchedK,
      matchedBetaNAR,
      matched.alphaSimpleReg
    ),
    tHalfSimpleReg: calculateTHalfSimpleReg(matched.alphaSimpleReg),
  };

  const combinedBetaNAR = Math.max(combined.betaNAR, combined.betaSimpleReg);
  const K = combined.betaSimpleReg / combined.alphaSimpleReg;
  const tHalfNAR = calculateTHalfNAR(
    K,
    combinedBetaNAR,
    combined.alphaSimpleReg
  );
  const tHalfSimpleReg = calculateTHalfSimpleReg(combined.alphaSimpleReg);
  const combinedChart = {
    steadyState: K,
    betaNAR: combinedBetaNAR,
    alphaSimpleReg: combined.alphaSimpleReg,
    tHalfNAR,
    tHalfSimpleReg,
  };

  const ratio = tHalfSimpleReg / tHalfNAR;
  const percentFaster = (ratio - 1) * 100;

  const slides = [
    {
      text: (
        <>
          <p>
            Let's start by plotting both the negative
            autoregulation curve (in green) and the simple regulation curve (in
            grey).
          </p>
          <p className="mt-4">
            The simple regulation curve, as seen before, is given by the
            equation:
          </p>
          <div className="text-center my-8">
            <MathFormula
              variant="small"
              tex="X(t) = X_{st} (1 - e^{-\alpha_{simple} t})"
            />
          </div>
          <p>
            where <MathFormula variant="small" tex="\alpha_{simple}" /> is the
            removal rate for the simple regulation.
          </p>
        </>
      ),
      interactive: (
        <NegativeAutoregResponseTimeComparisonChart
          steadyState={K}
          betaNAR={combinedBetaNAR}
          alphaSimpleReg={combined.alphaSimpleReg}
        />
      ),
    },
    {
      text: (
        <>
          <p>
            The response time for simple regulation and negative autoregulation
            are given by the equations:
          </p>
          <div className="text-center flex flex-col gap-4 my-8">
            <MathFormula
              variant="small"
              tex="T_{1/2_{simple}} = \dfrac{\ln(2)}{\alpha_{simple}}"
            />
            <MathFormula
              variant="small"
              tex="T_{1/2_{NAR}} = \dfrac{K}{2 \beta_{NAR}}"
            />
          </div>
          <p>
            But before comparing them analytically, we can plot them on the
            chart
          </p>
        </>
      ),
      interactive: (
        <NegativeAutoregResponseTimeComparisonChart
          {...combinedChart}
          showResponseTime
        />
      ),
    },
    {
      text: (
        <>
          <p>
            Let's play with the two curves' parameters individually and see how
            it changes the curve and their response time (not a mathematically
            controlled comparison).
          </p>
          <div>
            <div className="mt-4">
              <label className="font-medium block mb-1.5">
                <MathFormula tex="\alpha_{simple}" />:{" "}
                {free.alphaSimpleReg.toFixed(2)}
              </label>
              <Slider
                value={[free.alphaSimpleReg]}
                onValueChange={setFree("alphaSimpleReg")}
                min={0.1}
                max={0.2}
                step={0.01}
                className="w-11/12"
              />
            </div>
            <div className="mt-4">
              <label className="font-medium block mb-1.5">
                <MathFormula tex="\beta_{NAR}" />: {free.betaNAR.toFixed(2)}
              </label>
              <Slider
                value={[free.betaNAR]}
                onValueChange={setFree("betaNAR")}
                min={28}
                max={50}
                step={1}
                className="w-11/12"
              />
            </div>
          </div>
        </>
      ),
      interactive: (
        <NegativeAutoregResponseTimeComparisonChart
          {...freeChart}
          showResponseTime
        />
      ),
    },
    {
      text: (
        <>
          <p>
            To make it a mathematically controlled comparison, we need to ensure
            that the steady state is the same for both curves:
          </p>
          <div className="text-center my-8">
            <MathFormula
              variant="small"
              tex="X_{st} = K = \dfrac{\beta_{simple}}{\alpha_{simple}}"
            />
          </div>
          <p>
            Try changing <MathFormula variant="small" tex="K" /> and see what
            happens:
          </p>
          <div className="mt-4">
            <label className="font-medium block mb-1.5">
              <MathFormula tex="K" />: {free.K.toFixed(2)}
            </label>
            <Slider
              value={[free.K]}
              onValueChange={setFree("K")}
              min={60}
              max={130}
              step={1}
              className="w-11/12"
            />
          </div>
        </>
      ),
      interactive: (
        <NegativeAutoregResponseTimeComparisonChart
          {...freeChart}
          showResponseTime
        />
      ),
    },
    {
      text: (
        <>
          <p>
            <MathFormula tex="K" /> depends on both{" "}
            <MathFormula tex="\beta_{simple}" /> and{" "}
            <MathFormula tex="\alpha_{simple}" />. Play around with changing{" "}
            <MathFormula tex="\beta_{simple}" /> and{" "}
            <MathFormula tex="\alpha_{simple}" /> while keeping{" "}
            <MathFormula tex="K" /> at 100.
          </p>
          <p className="mt-4">
            If you then match <MathFormula tex="\beta_{NAR}" /> with{" "}
            <MathFormula tex="\beta_{simple}" />, how do their response times
            compare?
          </p>
          <div>
            <div className="mt-6">
              <label className="font-medium block mb-1.5">
                <MathFormula tex="\beta_{simple}" />:{" "}
                {matched.betaSimpleReg.toFixed(2)}
              </label>
              <Slider
                value={[matched.betaSimpleReg]}
                onValueChange={setMatched("betaSimpleReg")}
                min={12}
                max={20}
                step={1}
                className="w-11/12"
              />
            </div>
            <div className="mt-4">
              <label className="font-medium block mb-1.5">
                <MathFormula tex="\alpha_{simple}" />:{" "}
                {matched.alphaSimpleReg.toFixed(2)}
              </label>
              <Slider
                value={[matched.alphaSimpleReg]}
                onValueChange={setMatched("alphaSimpleReg")}
                min={0.1}
                max={0.25}
                step={0.01}
                className="w-11/12"
              />
            </div>
            <div className="mt-4">
              <label className="font-medium block mb-1.5">
                <MathFormula tex="\beta_{NAR}" />: {matchedBetaNAR.toFixed(2)}
              </label>
              <Slider
                value={[matchedBetaNAR]}
                onValueChange={setMatched("betaNAR")}
                min={matched.betaSimpleReg}
                max={25}
                step={1}
                className="w-11/12"
              />
              <div className="mt-6">
                <MathFormula tex="K" />:{" "}
                <InlineCode
                  className={cn(
                    "bg-slate-200 text-slate-800",
                    matchedK.toFixed(2) === "100.00"
                      ? "bg-green-200 text-green-800"
                      : "bg-red-200 text-red-800"
                  )}
                >
                  {matchedK.toFixed(2)}
                </InlineCode>
              </div>
            </div>
          </div>
        </>
      ),
      interactive: (
        <NegativeAutoregResponseTimeComparisonChart
          {...matchedChart}
          showResponseTime
        />
      ),
    },
    {
      text: (
        <>
          <p>
            You might have noticed that, when keeping <MathFormula tex="K" /> at
            100 (or any constant value for that matter) and matching both
            promoter values, the two curves are the same. Negative
            autoregulation only pulls ahead when its promoter is stronger than
            simple regulation's.
          </p>
          <p className="mt-4">
            But how much faster? Let's create a ratio to compare:
          </p>
          <div className="flex flex-col text-center my-8">
            <MathFormula
              variant="small"
              tex="\text{ratio} = \dfrac{T_{1/2_{simple}}}{T_{1/2_{NAR}}}"
            />
            <MathFormula
              variant="small"
              className="mt-4"
              tex="\hspace{4.75em} \approx \dfrac{2\ln(2) \cdot \beta_{NAR}}{\beta_{simple}}"
            />
            <p className="mt-2 text-sm text-slate-500">
              for a promoter much stronger than simple regulation's. Here's{" "}
              <ExactRatioSheet />.
            </p>
          </div>
          <p>
            The ratio value gives us a multiplier for how much faster negative
            autoregulation is compared to simple regulation. If{" "}
            <MathFormula tex="T_{1/2_{simple}}" /> is 1s and{" "}
            <MathFormula tex="T_{1/2_{NAR}}" /> is 0.5s, then the ratio is 2, as
            in twice as fast.
          </p>
        </>
      ),
      interactive: (
        <NegativeAutoregResponseTimeComparisonChart
          {...matchedChart}
          showResponseTime
        />
      ),
    },
    {
      text: (
        <>
          <p>Combining everything:</p>
          <div>
            <div className="mt-4">
              <label className="font-medium block mb-1.5">
                <MathFormula variant="small" tex="\beta_{simple}" />:{" "}
                {combined.betaSimpleReg.toFixed(2)}
              </label>
              <Slider
                value={[combined.betaSimpleReg]}
                onValueChange={setCombined("betaSimpleReg")}
                min={12}
                max={20}
                step={1}
                className="w-11/12"
              />
            </div>
            <div className="mt-4">
              <label className="font-medium block mb-1.5">
                <MathFormula variant="small" tex="\alpha_{simple}" />:{" "}
                {combined.alphaSimpleReg.toFixed(2)}
              </label>
              <Slider
                value={[combined.alphaSimpleReg]}
                onValueChange={setCombined("alphaSimpleReg")}
                min={0.1}
                max={0.25}
                step={0.01}
                className="w-11/12"
              />
            </div>
            <div className="mt-4">
              <label className="font-medium block mb-1.5">
                <MathFormula variant="small" tex="\beta_{NAR}" />:{" "}
                {combinedBetaNAR.toFixed(2)}
              </label>
              <Slider
                value={[combinedBetaNAR]}
                onValueChange={setCombined("betaNAR")}
                min={combined.betaSimpleReg}
                max={26}
                step={1}
                className="w-11/12"
              />
            </div>
            <div className="mt-6 flex flex-col space-y-4 w-11/12">
              <div className="flex justify-between items-center">
                <label className="font-medium block mb-1.5">
                  <MathFormula
                    variant="small"
                    tex="K = X_{st} = \dfrac{\beta_{simple}}{\alpha_{simple}}"
                  />
                  :
                </label>
                <span>
                  <InlineCode variant="medium">{`${K.toFixed(2)}`}</InlineCode>
                </span>
              </div>
              <div className="mt-4 flex justify-between items-center">
                <label className="font-medium block mb-1.5">
                  <MathFormula
                    variant="small"
                    tex="T_{1/2_{NAR}}"
                  />
                  :
                </label>
                <span>
                  <InlineCode variant="medium">{`${tHalfNAR.toFixed(
                    2
                  )}`}</InlineCode>
                </span>
              </div>
              <div className="mt-4 flex justify-between items-center">
                <label className="font-medium block mb-1.5">
                  <MathFormula
                    variant="small"
                    tex="T_{1/2_{simple}} = \dfrac{\ln(2)}{\alpha_{simple}}"
                  />
                  :
                </label>
                <span>
                  <InlineCode variant="medium">{`${tHalfSimpleReg.toFixed(
                    2
                  )}`}</InlineCode>
                </span>
              </div>
              <div className="mt-4 flex justify-between items-center">
                <label className="font-medium block mb-1.5">
                  <MathFormula
                    variant="small"
                    tex="\text{Ratio} = \dfrac{T_{1/2_{simple}}}{T_{1/2_{NAR}}}"
                  />
                  :
                </label>
                <div className="flex flex-col items-end">
                  <span>
                    <InlineCode variant="medium">{`${ratio.toFixed(
                      2
                    )}`}</InlineCode>
                  </span>
                  <span className="text-sm text-slate-500">
                    {percentFaster.toFixed(0)}% faster
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      ),
      interactive: (
        <NegativeAutoregResponseTimeComparisonChart
          {...combinedChart}
          showResponseTime
        />
      ),
    },
  ];

  return <SlideDeck slides={slides} />;
};
