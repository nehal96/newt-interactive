import { useEffect, useState } from "react";
import { InteractiveTutorialContainer } from "@ui/layout";
import { useCircuitEvolution } from "./hooks";
import { Theme } from "./types";
import { CIRCUIT_CONFIG } from "./config";
import CircuitDashboard from "./CircuitDashboard";
import CircuitDisplay from "./Circuit";
import "@xyflow/react/dist/style.css";

const CircuitEvolutionSimulation = () => {
  const [numVariations, setNumVariations] = useState(
    CIRCUIT_CONFIG.VARIATIONS_PER_GENERATION.INITIAL
  );

  const {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    inputTableData,
    truthTable,
    accuracy,
    chartData,
    simulate,
    resetCircuit,
    mutationLogs,
    simulationType,
    setSimulationType,
    theme,
    toggleTheme,
  } = useCircuitEvolution({ numVariations });
  // The theme covers the whole page, so it lives on <html> while this figure is mounted.
  useEffect(() => {
    const root = document.documentElement;
    if (theme === Theme.EVANGELION) root.dataset.theme = theme;
    else delete root.dataset.theme;
    return () => {
      delete root.dataset.theme;
    };
  }, [theme]);

  const [showResetWarning, setShowResetWarning] = useState(false);
  const [skipResetWarning, setSkipResetWarning] = useState(false);

  return (
    <InteractiveTutorialContainer>
      <CircuitDisplay
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        simulate={simulate}
        resetCircuit={resetCircuit}
        simulationType={simulationType}
        setSimulationType={setSimulationType}
        chartData={chartData}
        showResetWarning={showResetWarning}
        setShowResetWarning={setShowResetWarning}
        skipResetWarning={skipResetWarning}
        setSkipResetWarning={setSkipResetWarning}
        theme={theme}
        toggleTheme={toggleTheme}
      />
      <CircuitDashboard
        simulationType={simulationType}
        numVariations={numVariations}
        setNumVariations={setNumVariations}
        theme={theme}
        toggleTheme={toggleTheme}
        inputTableData={inputTableData}
        truthTable={truthTable}
        accuracy={accuracy}
        chartData={chartData}
        mutationLogs={mutationLogs}
      />
    </InteractiveTutorialContainer>
  );
};

export default CircuitEvolutionSimulation;
