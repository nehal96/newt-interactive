import { Handle, Position } from "@xyflow/react";
import { FLOW } from "../palette";

const defaultStyle = {
  width: 25,
  height: 25,
  backgroundColor: "white",
  border: `1px solid ${FLOW.node}`,
  borderRadius: "50%",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
};

export const CircleNode = ({ data, isConnectable }) => {
  const { style, text, sourcePosition, targetPosition } = data;

  return (
    <div style={{ ...defaultStyle, ...style }}>
      {text && (
        <span style={{ color: style?.color || FLOW.node }} className="text-xs">
          {text}
        </span>
      )}
      <Handle
        type="target"
        position={targetPosition || Position.Top}
        isConnectable={isConnectable}
        style={{ visibility: "hidden" }}
      />
      <Handle
        type="source"
        position={sourcePosition || Position.Bottom}
        isConnectable={isConnectable}
        style={{ visibility: "hidden" }}
      />
    </div>
  );
};

