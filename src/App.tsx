import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import { BottomMetrics } from './components/BottomMetrics';
import { InfraNode, type FlowNodeData } from './components/InfraNode';
import { LeftPalette } from './components/LeftPalette';
import { RightInspector } from './components/RightInspector';
import { CUSTOM_TEMPLATE_ID, TopBar } from './components/TopBar';
import { TrafficEdge, type FlowEdgeData } from './components/TrafficEdge';
import { NODE_CATALOG } from './engine/catalog';
import { decodeArchitectureFromHash, encodeArchitectureToHash } from './engine/share';
import { createInitialSimState, stepSimulation, wouldCreateCycle } from './engine/simulator';
import { SIM_TEMPLATES } from './engine/templates';
import type {
  ArchEdge,
  ArchNode,
  ChaosState,
  InfraNodeData,
  NodeKind,
  SimulationState,
  TelemetryPoint,
} from './engine/types';

const nodeTypes = { infra: InfraNode };
const edgeTypes = { traffic: TrafficEdge };

function toFlowNodes(nodes: ArchNode[]): Node<FlowNodeData>[] {
  return nodes.map((n) => ({
    id: n.id,
    type: 'infra',
    position: n.position,
    data: { ...n.data },
  }));
}

function toFlowEdges(edges: ArchEdge[]): Edge<FlowEdgeData>[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    type: 'traffic',
    data: { label: e.label, running: true },
  }));
}

function toArchNodes(nodes: Node<FlowNodeData>[]): ArchNode[] {
  return nodes.map((n) => {
    const { metrics: _metrics, ...rest } = n.data;
    return {
      id: n.id,
      position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
      data: rest as InfraNodeData,
    };
  });
}

function toArchEdges(edges: Edge<FlowEdgeData>[]): ArchEdge[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: typeof e.data?.label === 'string' ? e.data.label : undefined,
  }));
}

function loadInitial() {
  const shared = decodeArchitectureFromHash(window.location.hash);
  if (shared) {
    return {
      templateId: CUSTOM_TEMPLATE_ID,
      name: shared.name,
      trafficMultiplier: shared.trafficMultiplier,
      nodes: shared.nodes,
      edges: shared.edges,
    };
  }
  const tpl = SIM_TEMPLATES[0];
  return {
    templateId: tpl.id,
    name: tpl.name,
    trafficMultiplier: tpl.defaultTrafficMultiplier,
    nodes: tpl.nodes,
    edges: tpl.edges,
  };
}

function SimulatorCanvas() {
  const initial = useMemo(() => loadInitial(), []);
  const { fitView, setCenter } = useReactFlow();

  const [activeTemplateId, setActiveTemplateId] = useState(initial.templateId);
  const [archName, setArchName] = useState(initial.name);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<FlowNodeData>>(
    toFlowNodes(initial.nodes),
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<FlowEdgeData>>(
    toFlowEdges(initial.edges),
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'updated'>('idle');
  const [notice, setNotice] = useState<string | null>(null);

  const [chaos, setChaos] = useState<ChaosState>({
    trafficMultiplier: initial.trafficMultiplier,
    cacheWarmth: 1,
    slowWorkers: false,
  });

  const simStateRef = useRef<SimulationState>(createInitialSimState());
  const archRef = useRef<{ nodes: ArchNode[]; edges: ArchEdge[]; chaos: ChaosState }>({
    nodes: initial.nodes,
    edges: initial.edges,
    chaos,
  });

  // Preserve original template edge weights separately from React Flow's data object.
  const edgeWeightsRef = useRef<Map<string, number | undefined>>(
    new Map(initial.edges.map((e) => [e.id, e.weight])),
  );

  // Sync refs for interval loop without resetting timer every frame.
  // When paused, immediately recompute a zero-elapsed snapshot so edits stay live.
  useEffect(() => {
    const aNodes = toArchNodes(nodes);
    const aEdges = toArchEdges(edges).map((e) => ({
      ...e,
      weight: edgeWeightsRef.current.get(e.id),
    }));
    archRef.current = { nodes: aNodes, edges: aEdges, chaos };
    if (!running) {
      const { result } = stepSimulation(aNodes, aEdges, chaos, simStateRef.current, 0);
      setSimulation(result);
    }
  }, [nodes, edges, chaos, running]);

  const initialSim = useMemo(
    () =>
      stepSimulation(
        initial.nodes,
        initial.edges,
        { trafficMultiplier: initial.trafficMultiplier, cacheWarmth: 1, slowWorkers: false },
        createInitialSimState(),
      ).result,
    [initial],
  );

  const [simulation, setSimulation] = useState(initialSim);
  const [history, setHistory] = useState<TelemetryPoint[]>([
    {
      t: 0,
      throughputRps: initialSim.throughputRps,
      errorRatePct: initialSim.errorRate * 100,
      p50Ms: initialSim.p50Ms,
      p95Ms: initialSim.p95Ms,
      p99Ms: initialSim.p99Ms,
      queueDepth: initialSim.totalQueueDepth,
      availabilityPct: initialSim.availabilityPct,
    },
  ]);

  const runTick = useCallback(
    (dtSeconds: number) => {
      const { nodes: aNodes, edges: aEdges, chaos: aChaos } = archRef.current;
      const { result, nextState } = stepSimulation(
        aNodes,
        aEdges,
        aChaos,
        simStateRef.current,
        dtSeconds,
      );
      simStateRef.current = nextState;
      setSimulation(result);
      setHistory((prev) => {
        const next: TelemetryPoint = {
          t: nextState.tick,
          throughputRps: result.throughputRps,
          errorRatePct: result.errorRate * 100,
          p50Ms: result.p50Ms,
          p95Ms: result.p95Ms,
          p99Ms: result.p99Ms,
          queueDepth: result.totalQueueDepth,
          availabilityPct: result.availabilityPct,
        };
        return [...prev.slice(-39), next];
      });
      // Gradually warm cache back up after a Redis flush.
      if (aChaos.cacheWarmth < 1) {
        setChaos((c) => ({
          ...c,
          cacheWarmth: Math.min(1, c.cacheWarmth + 0.045 * dtSeconds * 2),
        }));
      }
    },
    [],
  );

  useEffect(() => {
    if (!running) return;
    const ms = Math.max(200, Math.round(500 / speed));
    const timer = window.setInterval(() => runTick(0.5), ms);
    return () => window.clearInterval(timer);
  }, [running, speed, runTick]);

  // Inject live metrics into React Flow nodes and edges cleanly.
  const displayNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        data: { ...node.data, metrics: simulation.nodes[node.id] },
      })),
    [nodes, simulation.nodes],
  );

  const displayEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,
        data: {
          ...edge.data,
          metrics: simulation.edges[edge.id],
          running,
        },
      })),
    [edges, simulation.edges, running],
  );

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    const found = nodes.find((n) => n.id === selectedNodeId);
    if (!found) return null;
    const { metrics: _m, ...rest } = found.data;
    return { id: found.id, position: found.position, data: rest as InfraNodeData };
  }, [nodes, selectedNodeId]);

  const hasKilledDb = useMemo(
    () => nodes.some((n) => n.data.kind === 'db' && n.data.failed),
    [nodes],
  );

  const hasActiveCache = useMemo(
    () => nodes.some((n) => n.data.kind === 'cache' && !n.data.failed && n.data.replicas > 0),
    [nodes],
  );

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((cur) => (cur === message ? null : cur));
    }, 2600);
  }, []);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target || connection.source === connection.target) {
        return;
      }
      if (wouldCreateCycle(edges, connection.source, connection.target)) {
        showNotice('Cycle blocked: the simulator models directed acyclic flows.');
        return;
      }
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `e-${connection.source}-${connection.target}-${Date.now().toString(36)}`,
            type: 'traffic',
            data: { running },
          },
          eds,
        ),
      );
    },
    [edges, setEdges, running, showNotice],
  );

  const handleSelectTemplate = useCallback(
    (id: string) => {
      const tpl = SIM_TEMPLATES.find((t) => t.id === id);
      if (!tpl) return;
      setActiveTemplateId(tpl.id);
      setArchName(tpl.name);
      edgeWeightsRef.current = new Map(tpl.edges.map((e) => [e.id, e.weight]));
      setNodes(toFlowNodes(tpl.nodes));
      setEdges(toFlowEdges(tpl.edges));
      setSelectedNodeId(null);
      simStateRef.current = createInitialSimState();
      const nextChaos: ChaosState = {
        trafficMultiplier: tpl.defaultTrafficMultiplier,
        cacheWarmth: 1,
        slowWorkers: false,
      };
      setChaos(nextChaos);
      const fresh = stepSimulation(tpl.nodes, tpl.edges, nextChaos, createInitialSimState()).result;
      setSimulation(fresh);
      setHistory([
        {
          t: 0,
          throughputRps: fresh.throughputRps,
          errorRatePct: fresh.errorRate * 100,
          p50Ms: fresh.p50Ms,
          p95Ms: fresh.p95Ms,
          p99Ms: fresh.p99Ms,
          queueDepth: fresh.totalQueueDepth,
          availabilityPct: fresh.availabilityPct,
        },
      ]);
      window.history.replaceState(null, '', window.location.pathname);
      window.setTimeout(() => fitView({ padding: 0.16, duration: 300 }), 40);
    },
    [setNodes, setEdges, fitView],
  );

  const handleAddNode = useCallback(
    (kind: NodeKind) => {
      const id = `${kind}-${Date.now().toString(36).slice(-4)}`;
      const offset = (nodes.length % 5) * 32;
      const newNode: Node<FlowNodeData> = {
        id,
        type: 'infra',
        position: { x: 420 + offset, y: 140 + offset },
        data: { ...NODE_CATALOG[kind].defaults },
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(id);
    },
    [nodes.length, setNodes],
  );

  const handleUpdateNode = useCallback(
    (id: string, patch: Partial<InfraNodeData>) => {
      setNodes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      );
    },
    [setNodes],
  );

  const handleDeleteNode = useCallback(
    (id: string) => {
      setNodes((prev) => prev.filter((n) => n.id !== id));
      setEdges((prev) => prev.filter((e) => e.source !== id && e.target !== id));
      setSelectedNodeId((cur) => (cur === id ? null : cur));
    },
    [setNodes, setEdges],
  );

  const handleFocusNode = useCallback(
    (id: string) => {
      const found = nodes.find((n) => n.id === id);
      if (!found) return;
      setSelectedNodeId(id);
      setCenter(found.position.x + 100, found.position.y + 60, { zoom: 1.05, duration: 350 });
    },
    [nodes, setCenter],
  );

  const handleKillPrimaryDb = useCallback(() => {
    setNodes((prev) => {
      const shouldRevive = prev.some((n) => n.data.kind === 'db' && n.data.failed);
      return prev.map((n) =>
        n.data.kind === 'db' ? { ...n, data: { ...n.data, failed: !shouldRevive } } : n,
      );
    });
  }, [setNodes]);

  const handleFlushCache = useCallback(() => {
    if (!hasActiveCache) return;
    setChaos((c) => ({ ...c, cacheWarmth: 0.08 }));
  }, [hasActiveCache]);

  const handleClearChaos = useCallback(() => {
    setChaos({ trafficMultiplier: 1, cacheWarmth: 1, slowWorkers: false });
    setNodes((prev) =>
      prev.map((n) => (n.data.failed ? { ...n, data: { ...n.data, failed: false } } : n)),
    );
    simStateRef.current = createInitialSimState();
  }, [setNodes]);

  const handleShare = useCallback(async () => {
    const safeNodes = toArchNodes(nodes).map((n) => ({
      ...n,
      data: {
        ...n.data,
        label: n.data.label.trim().slice(0, 120) || NODE_CATALOG[n.data.kind].name,
      },
    }));
    const hash = encodeArchitectureToHash({
      v: 1,
      name: archName.trim().slice(0, 120) || 'Shared Architecture',
      trafficMultiplier: chaos.trafficMultiplier,
      nodes: safeNodes,
      edges: toArchEdges(edges).map((e) => ({
        ...e,
        weight: edgeWeightsRef.current.get(e.id),
      })),
    });
    if (!hash) {
      showNotice('Architecture is too large for a share link. Use Export JSON instead.');
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    let nextStatus: 'copied' | 'updated' = 'updated';
    try {
      await navigator.clipboard.writeText(url);
      nextStatus = 'copied';
    } catch {
      nextStatus = 'updated';
      showNotice('Clipboard blocked — copy the updated link from your address bar.');
    }
    setShareStatus(nextStatus);
    window.setTimeout(() => setShareStatus('idle'), 2200);
  }, [archName, chaos.trafficMultiplier, nodes, edges, showNotice]);

  const handleExportJson = useCallback(() => {
    const payload = {
      name: archName,
      exportedAt: new Date().toISOString(),
      trafficMultiplier: chaos.trafficMultiplier,
      nodes: toArchNodes(nodes),
      edges: toArchEdges(edges).map((e) => ({
        ...e,
        weight: edgeWeightsRef.current.get(e.id),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${archName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.architecture.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [archName, chaos.trafficMultiplier, nodes, edges]);

  const handleReset = useCallback(() => {
    if (activeTemplateId === CUSTOM_TEMPLATE_ID) {
      edgeWeightsRef.current = new Map(initial.edges.map((e) => [e.id, e.weight]));
      setNodes(toFlowNodes(initial.nodes));
      setEdges(toFlowEdges(initial.edges));
      setSelectedNodeId(null);
      simStateRef.current = createInitialSimState();
      setChaos({
        trafficMultiplier: initial.trafficMultiplier,
        cacheWarmth: 1,
        slowWorkers: false,
      });
      return;
    }
    handleSelectTemplate(activeTemplateId);
  }, [activeTemplateId, initial, setNodes, setEdges, handleSelectTemplate]);

  return (
    <div className="flex h-full w-full flex-col bg-slate-950">
      <TopBar
        activeTemplateId={activeTemplateId}
        customLabel={archName}
        onSelectTemplate={handleSelectTemplate}
        running={running}
        onToggleRunning={() => setRunning((r) => !r)}
        speed={speed}
        onChangeSpeed={setSpeed}
        onShare={handleShare}
        shareStatus={shareStatus}
        onExportJson={handleExportJson}
        onReset={handleReset}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftPalette
          onAddNode={handleAddNode}
          chaos={chaos}
          onSetTrafficMultiplier={(val) => setChaos((c) => ({ ...c, trafficMultiplier: val }))}
          onKillPrimaryDb={handleKillPrimaryDb}
          onFlushCache={handleFlushCache}
          onToggleSlowWorkers={() => setChaos((c) => ({ ...c, slowWorkers: !c.slowWorkers }))}
          onClearChaos={handleClearChaos}
          hasKilledDb={hasKilledDb}
          hasActiveCache={hasActiveCache}
        />

        <main className="relative min-w-0 flex-1">
          {notice && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-lg border border-amber-500/40 bg-slate-900/95 px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg backdrop-blur">
              {notice}
            </div>
          )}
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onPaneClick={() => setSelectedNodeId(null)}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            fitViewOptions={{ padding: 0.16 }}
            deleteKeyCode={['Backspace', 'Delete']}
            proOptions={{ hideAttribution: false }}
            className="bg-slate-950"
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1.2}
              color="#1e293b"
            />
            <Controls position="bottom-left" />
            <MiniMap
              position="bottom-right"
              nodeStrokeWidth={2}
              pannable
              zoomable
              maskColor="rgba(2, 6, 23, 0.72)"
              nodeColor={(n) => {
                const st = simulation.nodes[n.id]?.status;
                if (st === 'failed' || st === 'critical') return '#f43f5e';
                if (st === 'warning') return '#fbbf24';
                return '#38bdf8';
              }}
            />
          </ReactFlow>
        </main>

        <RightInspector
          selectedNode={selectedNode}
          simulation={simulation}
          onUpdateNode={handleUpdateNode}
          onDeleteNode={handleDeleteNode}
          onFocusNode={handleFocusNode}
        />
      </div>

      <BottomMetrics simulation={simulation} history={history} />
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <SimulatorCanvas />
    </ReactFlowProvider>
  );
}
