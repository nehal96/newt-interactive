import { EdgeMarker, MarkerType } from "@xyflow/react";
import { CircuitNode, CircuitEdge, CircuitNodeTypes } from "./types";
import { CIRCUIT_CONFIG } from "./config";
import { FLOW } from "@viz/flow";

export const chartStyles = {
  view: {
    width: 200,
    height: 100,
    padding: { top: 5, right: 10, bottom: 10, left: 25 },
  },
  frame: "#64748b",
  line: FLOW.node,
  threshold: "#94a3b8",
  marker: "#ef4444",
  delay: "rgba(254, 243, 199, 0.6)",
};

export const edgeStyles = {
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: FLOW.edge,
    width: 8,
    height: 8,
  },
  style: {
    stroke: FLOW.edge,
    strokeWidth: 2,
    strokeDasharray: "5,5", // why does changing this to 4,4 make the line animation stutter?
  },
};

export const circuitStyles = {
  promoter: {
    active: {
      stroke: "#22c55e",
      strokeWidth: 2,
    },
    inactive: {
      stroke: FLOW.outline,
      strokeWidth: 1.5,
    },
  },
  edge: {
    active: {
      stroke: FLOW.node,
      markerColor: FLOW.node,
    },
    inactive: {
      stroke: FLOW.edge,
      markerColor: FLOW.edge,
    },
  },
  proximityZone: {
    near: {
      backgroundColor: "rgba(34, 197, 94, 0.1)",
      border: "2px dashed #86efac",
    },
    far: {
      backgroundColor: "rgba(248, 113, 113, 0.1)",
      border: "2px dashed #fca5a5",
    },
  },
};

interface CircuitState {
  signalForX: boolean;
  accumulationProgress: number;
  isAccumulating: boolean;
  zState: { state: string; progress: number };
  isPlaying: boolean;
}

export const updateNode = (
  node: CircuitNode,
  state: CircuitState
): CircuitNode => {
  const {
    signalForX,
    accumulationProgress,
    isAccumulating,
    zState,
    isPlaying,
  } = state;
  const XstarBaseY = 160;
  const YstarBaseY = 160;

  switch (node.id) {
    case "Y*": // Y TF node
      return {
        ...node,
        data: {
          ...node.data,
          progress: accumulationProgress,
          isAccumulating,
        },
        position: {
          x: node.position.x,
          y:
            YstarBaseY +
            (accumulationProgress === 1
              ? CIRCUIT_CONFIG.ACTIVE_TF_Y_OFFSET
              : 0),
        },
        style: { transition: "all 0.5s ease" },
      };

    case "y-promoter":
      return {
        ...node,
        data: {
          ...node.data,
          svgStyle:
            accumulationProgress === 1
              ? circuitStyles.promoter.active
              : circuitStyles.promoter.inactive,
        },
      };

    case "X*2": // X TF node
      return {
        ...node,
        data: {
          ...node.data,
          progress: signalForX ? 1 : 0,
          isAccumulating: false,
        },
        position: {
          x: node.position.x,
          y: XstarBaseY + (signalForX ? CIRCUIT_CONFIG.ACTIVE_TF_Y_OFFSET : 0),
        },
        style: { transition: "all 0.5s ease" },
      };

    case "x-promoter":
      return {
        ...node,
        data: {
          ...node.data,
          svgStyle: signalForX
            ? circuitStyles.promoter.active
            : circuitStyles.promoter.inactive,
        },
      };

    case "Z":
      return {
        ...node,
        data: {
          ...node.data,
          isActive: signalForX && accumulationProgress === 1 && isPlaying,
          progress: state.zState.progress,
          isAccumulating: state.zState.state === "accumulating",
          svgStyle: {
            opacity: state.zState.state === "inactive" ? 0.5 : 1,
          },
        },
      };

    case "z-promoter":
      return {
        ...node,
        data: {
          ...node.data,
          svgStyle:
            state.zState.progress === 1
              ? circuitStyles.promoter.active
              : circuitStyles.promoter.inactive,
        },
      };

    default:
      return node;
  }
};

export const updateEdge = (
  edge: CircuitEdge,
  state: CircuitState
): CircuitEdge => {
  const { signalForX, zState, isPlaying } = state;

  if (edge.id === "z-gene-to-Z") {
    const isAccumulating = zState.state === "accumulating";
    return {
      ...edge,
      animated: isAccumulating && isPlaying,
      style: {
        ...edge.style,
        strokeWidth: 2,
        stroke: isAccumulating
          ? circuitStyles.edge.active.stroke
          : circuitStyles.edge.inactive.stroke,
      },
      markerEnd: {
        ...(edge.markerEnd as EdgeMarker),
        color: isAccumulating
          ? circuitStyles.edge.active.markerColor
          : circuitStyles.edge.inactive.markerColor,
      },
    };
  }

  return {
    ...edge,
    animated:
      ["X", "X*1", "Y"].includes(edge.source) && isPlaying && signalForX,
  };
};

export const generateProximityZone = (
  nodeId: string,
  nodePosition: { x: number; y: number },
  isNearAtStart: boolean
): CircuitNode => {
  return {
    id: `${nodeId}-proximity-zone`,
    type: "circle" as CircuitNodeTypes,
    position: {
      x:
        nodePosition.x +
        CIRCUIT_CONFIG.NODE_DIMENSIONS.PROTEIN.CENTER_OFFSET -
        CIRCUIT_CONFIG.PROXIMITY_THRESHOLD / 2,
      y:
        nodePosition.y +
        CIRCUIT_CONFIG.NODE_DIMENSIONS.PROTEIN.CENTER_OFFSET -
        CIRCUIT_CONFIG.PROXIMITY_THRESHOLD / 2,
    },
    data: {
      style: {
        width: CIRCUIT_CONFIG.PROXIMITY_THRESHOLD,
        height: CIRCUIT_CONFIG.PROXIMITY_THRESHOLD,
        backgroundColor: isNearAtStart
          ? circuitStyles.proximityZone.near.backgroundColor
          : circuitStyles.proximityZone.far.backgroundColor,
        border: isNearAtStart
          ? circuitStyles.proximityZone.near.border
          : circuitStyles.proximityZone.far.border,
        borderRadius: "50%",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: -1,
      },
    },
    draggable: false,
    selectable: false,
  };
};
