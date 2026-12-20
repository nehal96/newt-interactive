import type { NodeStyle } from "@viz/flow";
import {
  CircuitNode,
  CircuitEdge,
  TruthTableRow,
  Theme,
} from "./types";
import { CIRCUIT_CONFIG } from "./config";
import { FLOW } from "@viz/flow";

export const getThemeStyles = (theme: string): NodeStyle => ({
  backgroundColor: theme === Theme.EVANGELION ? "#E65B08" : "#fff",
  color: theme === Theme.EVANGELION ? "white" : FLOW.node,
  borderColor: theme === Theme.EVANGELION ? "#E65B08" : FLOW.node,
});

export const formatInitialNodes = (nodes: CircuitNode[], theme: string) => {
  const themeStyles = getThemeStyles(theme);

  return nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      style: {
        ...themeStyles,
      },
    },
  }));
};

// Logic Gates
export const evaluateNAND = (input1: number, input2: number): number => {
  return input1 === 1 && input2 === 1 ? 0 : 1;
};

export const goal = (x: number, y: number, z: number, w: number): number => {
  return Number(
    (w && x && !y && !z) ||
      (w && !x && y && !z) ||
      (!w && x && !y && z) ||
      (!w && !x && y && z)
  );
};

// Circuit Evaluation
export const evaluateCircuit = (
  nodes: CircuitNode[],
  edges: CircuitEdge[]
): Record<string, number> => {
  const nodeValues: Record<string, number> = {};

  nodes
    .filter((node) => node.type === "circle")
    .forEach((node) => {
      if (typeof node.data.booleanValue !== "number") {
        throw new Error(`Node ${node.id} missing boolean value`);
      }
      nodeValues[node.id] = node.data.booleanValue;
    });

  const { gates, inputs } = getInputTableData(edges);

  // In signal-flow order: each pass evaluates every gate whose inputs are known.
  let pending = gates.map((gateId, i) => ({ gateId, sources: inputs[i] }));
  while (pending.length) {
    const ready = pending.filter(({ sources }) =>
      sources.every((source) => nodeValues[source] !== undefined)
    );
    if (!ready.length) {
      throw new Error("Circuit has a feedback loop");
    }
    ready.forEach(({ gateId, sources }) => {
      nodeValues[gateId] = evaluateNAND(
        nodeValues[sources[0]],
        nodeValues[sources[1]]
      );
    });
    pending = pending.filter((gate) => !ready.includes(gate));
  }

  return nodeValues;
};

// Input Processing
export const getInputTableData = (edges: CircuitEdge[]) => {
  const gateInputs: Record<string, string[]> = {};

  edges.forEach((edge) => {
    if (!gateInputs[edge.target]) {
      gateInputs[edge.target] = [];
    }
    gateInputs[edge.target].push(edge.source);
  });

  const sortedGates = Object.keys(gateInputs).sort(
    (a, b) => parseInt(a) - parseInt(b)
  );

  return {
    gates: sortedGates,
    inputs: sortedGates.map((gate) => gateInputs[gate].sort()),
  };
};

// Truth Table Generation
export const generateTruthTable = (
  nodes: CircuitNode[],
  edges: CircuitEdge[]
): TruthTableRow[] => {
  const table: TruthTableRow[] = [];
  const nandGates = nodes.filter((node) => node.type === "nandGate");

  if (nandGates.length === 0) {
    throw new Error("No NAND gates found in circuit");
  }

  const outputNodeId = nandGates
    .map((node) => node.id)
    .sort((a, b) => parseInt(b) - parseInt(a))[0];

  // Calculate total combinations (2^NUM_INPUTS)
  const totalCombinations = Math.pow(2, CIRCUIT_CONFIG.NUM_INPUTS);

  for (let i = 0; i < totalCombinations; i++) {
    // Create inputs array dynamically based on NUM_INPUTS
    const inputs = Array.from(
      { length: CIRCUIT_CONFIG.NUM_INPUTS },
      (_, idx) => (i >> (CIRCUIT_CONFIG.NUM_INPUTS - 1 - idx)) & 1
    );

    const tempNodes = updateNodesWithInputs(nodes, inputs);
    const circuitOutput = evaluateCircuit(tempNodes, edges);
    const goalOutput = goal(inputs[0], inputs[1], inputs[2], inputs[3]);

    table.push({
      inputs,
      circuitOutput: circuitOutput[outputNodeId],
      goalOutput: goalOutput ? 1 : 0,
    });
  }

  return table;
};

export const fitnessOf = (nodes: CircuitNode[], edges: CircuitEdge[]) => {
  const table = generateTruthTable(nodes, edges);
  return (
    table.filter((row) => row.circuitOutput === row.goalOutput).length /
    table.length
  );
};

const updateNodesWithInputs = (
  nodes: CircuitNode[],
  inputs: number[]
): CircuitNode[] => {
  return nodes.map((node) => {
    if (node.type === "circle") {
      const index = parseInt(node.id) - 1;
      return {
        ...node,
        data: { ...node.data, booleanValue: inputs[index] },
      };
    }
    return node;
  });
};

// Mutation Logic
export const generateValidMutation = (
  nodes: CircuitNode[],
  edges: CircuitEdge[]
) => {
  // Calculate the highest valid source ID (inputs + all NAND gates except the last one)
  const maxSourceId =
    nodes
      .filter((node) => node.type === "nandGate")
      .map((node) => parseInt(node.id))
      .sort((a, b) => b - a)[0] - 1;

  const possibleSources = nodes
    .filter((node) => parseInt(node.id) <= maxSourceId)
    .map((node) => node.id);

  const possibleTargets = nodes
    .filter((node) => node.type === "nandGate")
    .map((node) => node.id);

  const currentSourceOutputs = countSourceOutputs(edges);
  const validEdgesToRemove = filterValidEdgesToRemove(
    edges,
    currentSourceOutputs
  );
  const edgeToMutate =
    validEdgesToRemove[Math.floor(Math.random() * validEdgesToRemove.length)];

  if (!edgeToMutate) return null;

  const remainingEdges = edges.filter((edge) => edge.id !== edgeToMutate.id);
  const { newSource, newTarget } = generateNewConnection(
    possibleSources,
    possibleTargets,
    remainingEdges
  );

  return {
    oldEdge: edgeToMutate,
    newEdge: {
      id: `e${newSource}-${newTarget}`,
      source: newSource,
      target: newTarget,
    },
  };
};

const countSourceOutputs = (edges: CircuitEdge[]): Record<string, number> => {
  return edges.reduce(
    (acc, edge) => ({
      ...acc,
      [edge.source]: (acc[edge.source] || 0) + 1,
    }),
    {}
  );
};

const filterValidEdgesToRemove = (
  edges: CircuitEdge[],
  currentSourceOutputs: Record<string, number>
): CircuitEdge[] => {
  return edges.filter((edge) => {
    const isInputNode = parseInt(edge.source) <= CIRCUIT_CONFIG.NUM_INPUTS;
    return !isInputNode || currentSourceOutputs[edge.source] > 1;
  });
};

const generateNewConnection = (
  possibleSources: string[],
  possibleTargets: string[],
  remainingEdges: CircuitEdge[]
) => {
  const targetInputCounts = remainingEdges.reduce(
    (acc, edge) => ({
      ...acc,
      [edge.target]: (acc[edge.target] || 0) + 1,
    }),
    {}
  );

  const existingConnections = new Set(
    remainingEdges.map((edge) => `${edge.source}-${edge.target}`)
  );

  const validTargets = possibleTargets.filter(
    (target) => (targetInputCounts[target] || 0) < 2
  );

  let attempts = 0;
  let newSource: string, newTarget: string;

  do {
    newTarget = validTargets[Math.floor(Math.random() * validTargets.length)];
    // A loop of gates has no single output per input row, so the truth table
    // (and fitness) would be undefined: a wire may not close one.
    const target = newTarget;
    const loopFree = possibleSources.filter(
      (source) => source !== target && !reaches(remainingEdges, target, source)
    );
    const disconnectedInputs = findDisconnectedInputs(loopFree, remainingEdges);
    newSource = selectNewSource(disconnectedInputs, loopFree);
    attempts++;

    if (attempts > 100) {
      throw new Error("No valid mutations available");
    }
  } while (!newSource || existingConnections.has(`${newSource}-${newTarget}`));

  return { newSource, newTarget };
};

const reaches = (edges: CircuitEdge[], from: string, to: string) => {
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length) {
    const node = stack.pop()!;
    if (node === to) return true;
    if (seen.has(node)) continue;
    seen.add(node);
    edges
      .filter((edge) => edge.source === node)
      .forEach((edge) => stack.push(edge.target));
  }
  return false;
};

const findDisconnectedInputs = (
  possibleSources: string[],
  edges: CircuitEdge[]
): string[] => {
  return possibleSources.filter(
    (source) =>
      parseInt(source) <= CIRCUIT_CONFIG.NUM_INPUTS &&
      !edges.some((edge) => edge.source === source)
  );
};

const selectNewSource = (
  disconnectedInputs: string[],
  possibleSources: string[]
): string => {
  return disconnectedInputs.length > 0
    ? disconnectedInputs[Math.floor(Math.random() * disconnectedInputs.length)]
    : possibleSources[Math.floor(Math.random() * possibleSources.length)];
};
