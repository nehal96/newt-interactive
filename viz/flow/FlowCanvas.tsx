import { ReactFlow, type ReactFlowProps } from "@xyflow/react";
import { useMediaQuery } from "@hooks/use-media-query";

/**
 * React Flow inside an essay: the wheel and a finger scroll the page, not the
 * canvas. Pass any prop to override.
 */
export function FlowCanvas(props: ReactFlowProps) {
  const touch = useMediaQuery("(pointer: coarse)");
  return (
    <ReactFlow
      zoomOnScroll={false}
      preventScrolling={false}
      zoomOnDoubleClick={false}
      panOnDrag={!touch}
      {...props}
    />
  );
}
