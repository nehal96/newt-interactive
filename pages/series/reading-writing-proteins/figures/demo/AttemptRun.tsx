// The 1970 array run on the fragment the reader aligned by hand.
import ArrayRun from "../array/ArrayRun";
import { PAIR, useAttempt } from "./attempt";

export default function AttemptRun() {
  const { matches } = useAttempt();
  return (
    <ArrayRun
      across={PAIR.bottom}
      down={PAIR.top}
      acrossLabel={PAIR.bottomLabel}
      downLabel={PAIR.topLabel}
      byHand={matches}
    />
  );
}
