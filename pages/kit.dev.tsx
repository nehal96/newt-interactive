import Head from "next/head";
import { useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Accordion,
  Button,
  Chip,
  Derivation,
  ParamSlider,
  Segmented,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  TippyTooltip,
  TippyTooltipContent,
} from "@ui/controls";
import { Figure, PageShell } from "@ui/layout";
import MathFormula from "@ui/prose/MathFormula";
import { Line, Plot, XAxis, YAxis } from "@viz/chart";
import { CircleNode, FloatingEdge, FlowCanvas } from "@viz/flow";

/* Review surface for the shared controls. A .dev.tsx route: dev server only. */

const SERIES = [
  { key: "acid", label: "acid", color: "#7C5CDB" },
  { key: "co2", label: "CO₂", color: "#2F9E6E" },
  { key: "bpg", label: "2,3-BPG", color: "#C99A1E" },
];

const curve = Array.from({ length: 41 }, (_, i) => {
  const x = i / 2;
  return { x, y: (20 * x ** 2) / (5 ** 2 + x ** 2) };
});

const nodes = [0, 1, 2, 3, 4].map((i) => ({
  id: String(i),
  type: "circle",
  position: { x: 120 * Math.cos((i / 5) * 2 * Math.PI), y: 120 * Math.sin((i / 5) * 2 * Math.PI) },
  data: {},
}));
const edges = [
  ["0", "1"],
  ["1", "2"],
  ["2", "0"],
  ["3", "4"],
  ["0", "3"],
].map(([source, target]) => ({ id: `${source}-${target}`, source, target, type: "floating" }));

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-t border-ink-200 py-8">
    <h2 className="mb-4 font-mono text-xs uppercase tracking-[0.12em] text-ink-500">{title}</h2>
    {children}
  </section>
);

export default function Kit() {
  const [n, setN] = useState("4");
  const [on, setOn] = useState<Record<string, boolean>>({ acid: true });
  const [beta, setBeta] = useState(12);
  const [sw, setSw] = useState(false);

  return (
    <PageShell>
      <Head>
        <title>Kit</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="mx-auto max-w-prose px-5 py-12">
        <h1 className="font-title text-3xl">Control kit</h1>
        <p className="mt-2 text-ink-500">
          Every shared control, as the pieces will use them. Tab through the page to check focus.
        </p>

        <Section title="Segmented (one of N)">
          <Segmented
            label="Hill coefficient"
            value={n}
            onValueChange={setN}
            options={["1", "2", "4", "10", "50"].map((v) => ({ value: v, label: v }))}
          />
          <p className="mt-3 text-sm text-ink-500">Inside a panel, <code>variant="tabs"</code>:</p>
          <Segmented
            variant="tabs"
            label="Hill coefficient"
            value={n}
            onValueChange={setN}
            options={["1", "2", "4", "10", "50"].map((v) => ({ value: v, label: v }))}
            className="mt-2"
          />
          <p className="mt-3 text-sm text-ink-500">Existing Tabs, for comparison:</p>
          <Tabs value={n} onValueChange={setN} className="mt-2">
            <TabsList>
              {["1", "2", "4", "10", "50"].map((v) => (
                <TabsTrigger key={v} value={v}>
                  {v}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </Section>

        <Section title="Chip (on/off, series colour)">
          <div className="flex flex-wrap gap-2">
            {SERIES.map((s) => (
              <Chip
                key={s.key}
                color={s.color}
                pressed={!!on[s.key]}
                onPressedChange={(p) => setOn((c) => ({ ...c, [s.key]: p }))}
              >
                {s.label}
              </Chip>
            ))}
            <Chip pressed={!!on.plain} onPressedChange={(p) => setOn((c) => ({ ...c, plain: p }))}>
              no colour
            </Chip>
          </div>
        </Section>

        <Section title="ParamSlider, Switch, Button">
          <ParamSlider
            label={<MathFormula tex="\beta" />}
            name="β, maximal promoter activity"
            value={beta}
            onChange={setBeta}
            min={1}
            max={20}
            step={1}
            className="max-w-sm"
          />
          <div className="mt-6 flex items-center gap-3">
            <Switch checked={sw} onCheckedChange={setSw} aria-label="Allow self-loops" />
            <span className="text-sm">Allow self-loops</span>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="primary" disabled>
              Disabled
            </Button>
          </div>
        </Section>

        <Section title="Footnote, info, derivation">
          <p className="font-body text-lg leading-relaxed">
            Hemoglobin loads about 98% of its oxygen in the lungs
            <TippyTooltip
              variant="footnote"
              content={<TippyTooltipContent>A footnote: hover with a mouse, tap on a phone, or Tab to it and press Enter.</TippyTooltipContent>}
            />
            . A term with an{" "}
            <TippyTooltip content={<TippyTooltipContent>The info variant.</TippyTooltipContent>}>
              info pill
            </TippyTooltip>
            , and{" "}
            <Derivation label="a derivation" title="Example derivation">
              <p className="mb-3">starting with:</p>
              <MathFormula variant="small" className="ml-6" tex="\dfrac{dY}{dt} = \beta - \alpha Y" />
            </Derivation>{" "}
            that opens a side panel.
          </p>
        </Section>

        <Section title="Accordion">
          <Accordion variant="prose" title="Parts of the simulator">
            <p className="text-base">The chevron turns when it opens.</p>
          </Accordion>
        </Section>

        <Section title="Figure with a chart (text holds its size when narrow)">
          <Figure caption="A Hill curve on the shared chart. Narrow the window: tick labels stay ~11px.">
            <Plot
              width={440}
              height={220}
              padding={{ top: 10, right: 20, bottom: 40, left: 40 }}
              x={[0, 20]}
              y={[0, 22]}
              title="Activator input function"
            >
              <XAxis ticks={[[0, "0"], [5, "K"], [20, "20"]]} label="X*" />
              <YAxis ticks={[[20, "β"], [10, "β/2"]]} />
              <Line data={curve} stroke="#b23a28" />
            </Plot>
          </Figure>
        </Section>

        <Section title="FlowCanvas (wheel and finger scroll the page)">
          <div className="h-[300px]">
            <ReactFlowProvider>
              <FlowCanvas
                nodes={nodes}
                edges={edges}
                nodeTypes={{ circle: CircleNode }}
                edgeTypes={{ floating: FloatingEdge }}
                fitView
              />
            </ReactFlowProvider>
          </div>
        </Section>
      </div>
    </PageShell>
  );
}
