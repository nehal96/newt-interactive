import { useEffect, useId, useState } from "react";
import {
  Controls,
  Background,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import {
  Button,
  Label,
  ParamSlider,
  Segmented,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ui/controls";
import {
  InteractiveContainer,
  InteractiveTutorialContainer,
  TextContainer,
} from "@ui/layout";
import MathFormula from "@ui/prose/MathFormula";
import "@xyflow/react/dist/style.css";
import { CircleNode } from "./custom-nodes/CircleNode";
import FloatingEdge from "./FloatingEdge";
import { FlowCanvas } from "./FlowCanvas";
import { getMaxEdges, GraphType, getEdgeOptions } from "./random-graph";
import { FiInfo } from "react-icons/fi";
import { useRandomGNMNetwork } from "./hooks";

const GraphTypeTooltip = () => (
  <Tooltip>
    <TooltipTrigger aria-label="About graph types">
      <FiInfo size={14} className="ml-[3px] -translate-y-1 inline-block" />
    </TooltipTrigger>
    <TooltipContent>
      <p>
        In a <strong>directed</strong> graph, the connections between nodes
        (edges) have a specific direction. A → B is different from B → A.
      </p>
      <p className="mt-2">
        In an <strong>undirected</strong> graph, the edges don't have a
        direction. A → B is the same as B → A.
      </p>
    </TooltipContent>
  </Tooltip>
);
const AllowSelfLoopsTooltip = () => (
  <Tooltip>
    <TooltipTrigger aria-label="About self-loops">
      <FiInfo size={14} className="ml-[3px] -translate-y-1 inline-block" />
    </TooltipTrigger>
    <TooltipContent>
      <p>Allow a node to connect to itself.</p>
    </TooltipContent>
  </Tooltip>
);

const nodeTypes = {
  circle: CircleNode,
};
const edgeTypes = {
  floating: FloatingEdge,
};

type RandomGraphExplorerProps = { selfLoops?: boolean };

const RandomGraphExplorer = ({
  selfLoops = false,
}: RandomGraphExplorerProps) => {
  const [graphType, setGraphType] = useState<GraphType>("undirected");
  const [withSelfLoops, setWithSelfLoops] = useState(selfLoops);

  const [numNodes, setNumNodes] = useState(10);
  const [numEdges, setNumEdges] = useState(14);

  const { fitView } = useReactFlow();
  const selfLoopsId = useId();

  const { nodes, edges, maxEdges, generateNetwork } = useRandomGNMNetwork({
    numNodes,
    numEdges,
    graphType,
    withSelfLoops,
  });

  const onGraphTypeChange = (value: GraphType) => {
    setGraphType(value);
    // Update number of edges if it exceeds new maximum
    const newMaxEdges = getMaxEdges(numNodes, value, withSelfLoops);
    if (numEdges > newMaxEdges) {
      setNumEdges(newMaxEdges);
    }
  };
  const onWithSelfLoopsChange = (checked: boolean) => {
    setWithSelfLoops(checked);
    const newMaxEdges = getMaxEdges(numNodes, graphType, checked);
    if (numEdges > newMaxEdges) {
      setNumEdges(newMaxEdges);
    }
  };
  const onNumNodesChange = (value: number) => {
    setNumNodes(value);
    const newMaxEdges = getMaxEdges(value, graphType, withSelfLoops);
    if (numEdges > newMaxEdges) {
      setNumEdges(newMaxEdges);
    }
  };

  const edgeOptions = getEdgeOptions(graphType);

  const callback = () => {
    setTimeout(() => {
      fitView({
        padding: 0.4,
        duration: 350,
      });
    }, 0);
  };

  // generateNetwork changes identity with every control, so this also redraws on change.
  useEffect(() => {
    generateNetwork(callback);
  }, [generateNetwork]);

  return (
    <InteractiveTutorialContainer className="flex-col">
      <TextContainer className="lg:w-1/2 w-full max-w-[550px] self-center">
        <div className="space-y-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-800">
              Graph type
              <GraphTypeTooltip />
            </span>
            <Segmented
              label="Graph type"
              variant="tabs"
              className="bg-slate-150 [&>button:hover]:bg-transparent"
              value={graphType}
              onValueChange={onGraphTypeChange}
              options={[
                { value: "directed", label: "Directed" },
                { value: "undirected", label: "Undirected" },
              ]}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor={selfLoopsId}>
              Allow self-loops
              <AllowSelfLoopsTooltip />
            </Label>
            <Switch
              id={selfLoopsId}
              checked={withSelfLoops}
              onCheckedChange={onWithSelfLoopsChange}
            />
          </div>
          <ParamSlider
            label={
              <>
                Number of nodes (<MathFormula variant="small" tex="n" />)
              </>
            }
            name="Number of nodes"
            value={numNodes}
            onChange={onNumNodesChange}
            min={2}
            max={20}
            step={1}
            format={(v) => v.toFixed(0)}
          />
          <ParamSlider
            label={
              <>
                Number of edges (<MathFormula variant="small" tex="M" />)
              </>
            }
            name="Number of edges"
            value={numEdges}
            onChange={setNumEdges}
            min={0}
            max={maxEdges}
            step={1}
            format={(v) => v.toFixed(0)}
            hint={`max: ${maxEdges}`}
          />
        </div>
        <Button
          variant="primary"
          className="max-w-fit px-4 mt-10 self-center mb-2"
          onClick={() => generateNetwork(callback)}
        >
          Generate Network
        </Button>
      </TextContainer>
      <InteractiveContainer className="lg:w-1/2">
        <div className="h-[400px] p-3 border border-slate-200 rounded-md">
          <FlowCanvas
            fitView
            fitViewOptions={{
              maxZoom: 0.7,
            }}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultEdgeOptions={edgeOptions}
          >
            <Background />
            <Controls />
          </FlowCanvas>
        </div>
      </InteractiveContainer>
    </InteractiveTutorialContainer>
  );
};

const RandomGraphExplorerWithProvider = (props: RandomGraphExplorerProps) => (
  <ReactFlowProvider>
    <RandomGraphExplorer {...props} />
  </ReactFlowProvider>
);

export default RandomGraphExplorerWithProvider;
