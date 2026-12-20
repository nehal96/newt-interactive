import { Accordion, ParamSlider } from "@ui/controls";
import MathFormula from "@ui/prose/MathFormula";
import { UseSimulationReturn } from "./types";

const ParametersDisplay = ({
  params,
  updateParams,
}: Pick<UseSimulationReturn, "params" | "updateParams">) => {
  return (
    <div className="w-full sm:w-1/2 lg:mt-4 sm:mb-4 lg:mb-0">
      <Accordion
        title="Parameters"
        className="bg-slate-50 p-6"
        showTitleIcon={false}
      >
        <div className="flex flex-col gap-6">
          <div>
            <div className="text-sm font-mono mb-2">Protein Y:</div>
            <div className="flex flex-col gap-4">
              <ParamSlider
                label={<MathFormula tex="\alpha_Y" />}
                name="α Y, removal rate of Y"
                value={params.alphaY}
                onChange={(value) => updateParams({ alphaY: value })}
                min={0.01}
                max={0.5}
                step={0.01}
                format={(v) => v.toFixed(2)}
                className="mt-0 text-sm"
              />

              <ParamSlider
                label={<MathFormula tex="\beta_Y" />}
                name="β Y, production rate of Y"
                value={params.betaY}
                onChange={(value) => updateParams({ betaY: value })}
                min={0.1}
                max={5}
                step={0.1}
                format={(v) => v.toFixed(1)}
                className="mt-0 text-sm"
              />

              <ParamSlider
                label={<MathFormula tex="K_{YZ}" />}
                name="K YZ, Y activation threshold for Z"
                value={params.Kyz}
                onChange={(value) => updateParams({ Kyz: value })}
                min={1}
                max={10}
                step={0.5}
                format={(v) => v.toFixed(1)}
                className="mt-0 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="text-sm font-mono mb-2">Protein Z:</div>
            <div className="flex flex-col gap-4">
              <ParamSlider
                label={<MathFormula tex="\alpha_Z" />}
                name="α Z, removal rate of Z"
                value={params.alphaZ}
                onChange={(value) => updateParams({ alphaZ: value })}
                min={0.01}
                max={0.5}
                step={0.01}
                format={(v) => v.toFixed(2)}
                className="mt-0 text-sm"
              />

              <ParamSlider
                label={<MathFormula tex="\beta_Z" />}
                name="β Z, production rate of Z"
                value={params.betaZ}
                onChange={(value) => updateParams({ betaZ: value })}
                min={0.1}
                max={5}
                step={0.1}
                format={(v) => v.toFixed(1)}
                className="mt-0 text-sm"
              />
            </div>
          </div>
        </div>
      </Accordion>
    </div>
  );
};

export default ParametersDisplay;
