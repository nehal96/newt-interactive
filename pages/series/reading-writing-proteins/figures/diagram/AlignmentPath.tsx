// An alignment laid over a dot diagram: identical pairs circled, diagonal steps
// solid, gaps dashed.
import { type pairsOf } from "../../core/alignment";
import { RW } from "../palette";

export default function AlignmentPath({
  pairs,
  cell,
  margin,
  circles = "all",
}: {
  pairs: ReturnType<typeof pairsOf>;
  cell: number;
  margin: number;
  circles?: "all" | "matches";
}) {
  const c = (v: number) => margin + cell * (v + 0.5);
  return (
    <>
      {pairs.map(([i, j, same], k) => {
        const next = pairs[k + 1];
        const diagonal = next && next[0] - i === 1 && next[1] - j === 1;
        return (
          <g key={k}>
            {(circles === "all" || same) && (
              <circle cx={c(j)} cy={c(i)} r={cell * 0.42} fill="none" stroke={RW.structure} strokeWidth={1.5} />
            )}
            {next && (
              <line
                x1={c(j)}
                y1={c(i)}
                x2={c(next[1])}
                y2={c(next[0])}
                stroke={diagonal ? RW.structure : RW.gap}
                strokeWidth={2}
                strokeDasharray={diagonal ? undefined : "4 3"}
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}
    </>
  );
}
