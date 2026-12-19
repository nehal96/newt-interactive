import {
  calculateProteinData,
  calculateDelayTimeData,
  calculateAccumulationState,
  calculateZState,
} from "./calculations";

export const createSimulationMiddleware = (set, get) => {
  let intervalId: NodeJS.Timeout;

  const updateProteinData = () => {
    const state = get();

    // Calculate protein data
    const proteinYData = calculateProteinData(
      state.signalData,
      state.params.alphaY,
      state.params.betaY
    );

    const proteinZData = calculateProteinData(
      state.signalData,
      state.params.alphaZ,
      state.params.betaZ,
      {
        dependentData: proteinYData,
        threshold: state.params.Kyz,
      }
    );

    // Calculate animation states
    const { progress, isAccumulating } = calculateAccumulationState(
      proteinYData,
      state.params.Kyz
    );
    const zState = calculateZState(proteinZData, state.params);

    // Calculate delay data
    const delayTimeData = calculateDelayTimeData(
      proteinYData,
      state.params.Kyz,
      state.params.alphaY,
      state.params.betaY
    );

    set({
      proteinYData,
      proteinZData,
      delayTimeData,
      accumulationProgress: progress,
      isAccumulating,
      zState,
    });
  };

  // Handle simulation timer
  const startTimer = () => {
    if (intervalId) clearInterval(intervalId);

    const state = get();
    if (state.isPlaying && state.time < 60) {
      intervalId = setInterval(() => {
        const currentState = get();
        if (currentState.time >= 60) {
          set({ isPlaying: false });
          clearInterval(intervalId);
        } else {
          get().tick();
        }
      }, 1000);
    }
  };

  return {
    // Middleware actions
    _updateProteinData: updateProteinData,
    _startTimer: startTimer,
    _clearTimer: () => {
      if (intervalId) clearInterval(intervalId);
    },
  };
};
