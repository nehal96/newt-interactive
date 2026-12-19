import { useEffect, useState } from "react";
import { useNodesState, useEdgesState } from "@xyflow/react";
import {
  fitnessOf,
  generateValidMutation,
  generateTruthTable,
  getInputTableData,
  formatInitialNodes,
  getThemeStyles,
} from "./utils";
import { initialNodes, initialEdges } from "./data";
import { SimulationType, Theme } from "./types";

export const useCircuitEvolution = ({
  numVariations,
}: {
  numVariations: number;
}) => {
  const [theme, setTheme] = useState<Theme>(Theme.DEFAULT);
  const [nodes, setNodes, onNodesChange] = useNodesState(
    formatInitialNodes(initialNodes, theme)
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [chartData, setChartData] = useState<Array<{ x: number; y: number }>>(
    []
  );
  const [mutationLogs, setMutationLogs] = useState<string[]>([]);
  const [simulationType, setSimulationType] = useState<SimulationType>(
    SimulationType.MUTATION
  );
  const [showResetWarning, setShowResetWarning] = useState(false);
  const [skipResetWarning, setSkipResetWarning] = useState(false);
  const [pendingSimulationType, setPendingSimulationType] =
    useState<SimulationType | null>(null);

  // Update nodes when theme changes
  useEffect(() => {
    const themeStyles = getThemeStyles(theme);
    setNodes((currentNodes) =>
      currentNodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          style: {
            ...themeStyles,
          },
        },
      }))
    );
  }, [theme]);

  // Calculate initial fitness on first render
  useEffect(() => {
    try {
      setChartData([{ x: 0, y: fitnessOf(nodes, edges) }]);
    } catch (error) {
      console.error("Error calculating initial fitness:", error);
      setMutationLogs((prev) => [
        ...prev,
        `Error calculating initial fitness: ${error.message}`,
      ]);
    }
  }, []);

  const toggleTheme = () => {
    setTheme((prevTheme) =>
      prevTheme === Theme.DEFAULT ? Theme.EVANGELION : Theme.DEFAULT
    );
  };

  const mutateCircuit = () => {
    try {
      const mutation = generateValidMutation(nodes, edges);
      if (!mutation) {
        setMutationLogs((prev) => [
          ...prev,
          "Failed to generate valid mutation",
        ]);
        return;
      }

      const newEdges = [
        ...edges.filter((edge) => edge.id !== mutation.oldEdge.id),
        mutation.newEdge,
      ];
      const newFitness = fitnessOf(nodes, newEdges);

      setEdges(newEdges);
      setChartData((currentData) => [
        ...currentData,
        { x: currentData.length, y: newFitness },
      ]);
      setMutationLogs((prev) => [
        ...prev,
        `Removed ${mutation.oldEdge.source}->${mutation.oldEdge.target}, Added ${mutation.newEdge.source}->${mutation.newEdge.target}`,
      ]);
    } catch (error) {
      console.error("Error during circuit mutation:", error);
      setMutationLogs((prev) => [
        ...prev,
        `Error during circuit mutation: ${error.message}`,
      ]);
    }
  };

  const resetCircuit = () => {
    setNodes(formatInitialNodes(initialNodes, theme));
    setEdges(initialEdges);
    setChartData([{ x: 0, y: fitnessOf(initialNodes, initialEdges) }]);
    setMutationLogs([]);
  };

  const inputTableData = getInputTableData(edges);
  const truthTable = generateTruthTable(nodes, edges);
  const accuracy =
    (truthTable.filter((row) => row.circuitOutput === row.goalOutput).length /
      truthTable.length) *
    100;

  const simulateGeneration = () => {
    try {
      const currentEdges = [...edges];
      const currentFitness = chartData[chartData.length - 1]?.y ?? 0;

      let bestMutation = null;
      let bestFitness = currentFitness;

      for (let i = 0; i < numVariations; i++) {
        const mutation = generateValidMutation(nodes, currentEdges);
        if (!mutation) continue;

        const testEdges = [
          ...currentEdges.filter((edge) => edge.id !== mutation.oldEdge.id),
          mutation.newEdge,
        ];

        const newFitness = fitnessOf(nodes, testEdges);

        if (newFitness > bestFitness) {
          bestMutation = mutation;
          bestFitness = newFitness;
        }
      }

      if (bestMutation && bestFitness > currentFitness) {
        setEdges([
          ...currentEdges.filter(
            (edge) => edge.id !== bestMutation.oldEdge.id
          ),
          bestMutation.newEdge,
        ]);
        setChartData((currentData) => [
          ...currentData,
          { x: currentData.length, y: bestFitness },
        ]);
        setMutationLogs((prev) => [
          ...prev,
          `Removed ${bestMutation.oldEdge.source}->${
            bestMutation.oldEdge.target
          }, Added ${bestMutation.newEdge.source}->${
            bestMutation.newEdge.target
          } (Fitness: ${bestFitness.toFixed(3)})`,
        ]);
      } else {
        setChartData((currentData) => {
          const newGeneration = currentData.length;
          return [...currentData, { x: newGeneration, y: currentFitness }];
        });
        setMutationLogs((prev) => [
          ...prev,
          `No improvement found from ${numVariations} mutational variations`,
        ]);
      }
    } catch (error) {
      console.error("Error during generation simulation:", error);
      setMutationLogs((prev) => [
        ...prev,
        `Error during generation simulation: ${error.message}`,
      ]);
    }
  };

  const simulate = () => {
    if (simulationType === SimulationType.MUTATION) {
      mutateCircuit();
    } else {
      simulateGeneration();
    }
  };

  const handleSimulationTypeChange = (value: SimulationType) => {
    if (chartData.length === 0 || skipResetWarning) {
      setSimulationType(value);
      resetCircuit();
      return;
    }

    setPendingSimulationType(value);
    setShowResetWarning(true);
  };

  return {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    inputTableData,
    truthTable,
    accuracy,
    chartData,
    mutateCircuit,
    resetCircuit,
    mutationLogs,
    simulate,
    simulationType,
    setSimulationType,
    showResetWarning,
    setShowResetWarning,
    skipResetWarning,
    setSkipResetWarning,
    pendingSimulationType,
    setPendingSimulationType,
    handleSimulationTypeChange,
    theme,
    toggleTheme,
  };
};
