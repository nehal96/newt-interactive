// The globin fragment with free gaps, optionally drawn as a path on the grid
// while the reader drags.
import { pairsOf } from "../../core/alignment";
import AlignmentPath from "../diagram/AlignmentPath";
import DotDiagram from "../diagram/DotDiagram";
import StripPair from "../strip/StripPair";
import { useWidth } from "../useWidth";
import { PAIR, useAttempt } from "./attempt";

const { top, bottom, topLabel, bottomLabel } = PAIR;

export default function AttemptStrip({ grid = false }: { grid?: boolean }) {
  const { al, setAl } = useAttempt();
  const [ref, avail] = useWidth<HTMLDivElement>();

  return (
    <StripPair
      {...{ top, bottom, topLabel, bottomLabel }}
      penalty={0}
      showBest={false}
      value={al}
      onChange={setAl}
      extra={
        grid && (
          <>
            <div className="mb-1 font-ui text-xs text-ink-500">
              {topLabel} down the side, {bottomLabel} along the top
            </div>
            <div ref={ref}>
              <DotDiagram
                down={top}
                across={bottom}
                width={avail || 560}
                letters
                label={`${topLabel} against ${bottomLabel}, with your alignment as a path`}
              >
                {(cell, margin) => (
                  <AlignmentPath pairs={pairsOf(al)} cell={cell} margin={margin} circles="matches" />
                )}
              </DotDiagram>
            </div>
          </>
        )
      }
    />
  );
}
