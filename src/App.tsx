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
import { ChallengeHud, ChallengeModal } from './components/ChallengePanel';
import { InfraNode, type FlowNodeData } from './components/InfraNode';
import { LeftPalette } from './components/LeftPalette';
import { RightInspector } from './components/RightInspector';
import { CUSTOM_TEMPLATE_ID, TopBar } from './components/TopBar';
import { TrafficEdge, type FlowEdgeData } from './components/TrafficEdge';
import { NODE_CATALOG } from './engine/catalog';
import { evaluateChallenge } from './engine/challenges';
import { decodeArchitectureFromHash, encodeArchitectureToHash } from './engine/share';
import {
  createInitialSimState,
  stepAutoScaling,
  stepSimulation,
  wouldCreateCycle,
} from './engine/simulator';
import { SIM_TEMPLATES } from './engine/templates';
import type {
  ArchEdge,
  ArchNode,
  ChallengeSpec,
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
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'updated'>('idle');
  const [notice, setNotice] = useState<string | null>(null);

  // Responsive drawer & minimap state
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [canvasWide, setCanvasWide] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const mainRef = useRef<HTMLElement | null>(null);

  // Challenge mode state
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [activeChallenge, setActiveChallenge] = useState<ChallengeSpec | null>(null);

  const [chaos, setChaos] = useState<ChaosState>({
    trafficMultiplier: initial.trafficMultiplier,
    cacheWarmth: 1,
    slowWorkers: false,
  });

  const simStateRef = useRef<SimulationState>(createInitialSimState());
  const hpaCooldownsRef = useRef<Record<string, number>>({});
  const archRef = useRef<{ nodes: ArchNode[]; edges: ArchEdge[]; chaos: ChaosState }>({
    nodes: initial.nodes,
    edges: initial.edges,
    chaos,
  });
  const edgeWeightsRef = useRef<Map<string, number | undefined>>(
    new Map(initial.edges.map((e) => [e.id, e.weight])),
  );

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((cur) => (cur === message ? null : cur));
    }, 2600);
  }, []);

  const scheduleFitView = useCallback(() => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        fitView({ padding: 0.14, duration: 250 });
      });
    });
  }, [fitView]);

  // Observe canvas container size to keep nodes cleanly framed and toggle MiniMap.
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    let lastWidth = el.getBoundingClientRect().width;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      setCanvasWide(width >= 680);
      if (Math.abs(width - lastWidth) > 100 && width > 0) {
        lastWidth = width;
        scheduleFitView();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [scheduleFitView]);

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

      // Evaluate Kubernetes HPA / KEDA autoscaling policies and immediately
      // recompute a snapshot so inspector capacity/cost stay in sync on the same tick.
      const hpa = stepAutoScaling(aNodes, result.nodes, hpaCooldownsRef.current);
      hpaCooldownsRef.current = hpa.nextCooldowns;
      if (Object.keys(hpa.replicaChanges).length > 0) {
        const scaledArchNodes = aNodes.map((n) => {
          const nextRep = hpa.replicaChanges[n.id];
          return nextRep !== undefined ? { ...n, data: { ...n.data, replicas: nextRep } } : n;
        });
        archRef.current = { nodes: scaledArchNodes, edges: aEdges, chaos: aChaos };
        const refreshed = stepSimulation(
          scaledArchNodes,
          aEdges,
          aChaos,
          nextState,
          0,
        ).result;
        setSimulation(refreshed);
        setNodes((prev) =>
          prev.map((n) => {
            const nextRep = hpa.replicaChanges[n.id];
            return nextRep !== undefined ? { ...n, data: { ...n.data, replicas: nextRep } } : n;
          }),
        );
        const ev = hpa.events[0];
        showNotice(`HPA scaled ${ev.label}: ×${ev.from} → ×${ev.to} pods`);
      }

      // Gradually warm cache back up after a Redis flush.
      if (aChaos.cacheWarmth < 1) {
        setChaos((c) => ({
          ...c,
          cacheWarmth: Math.min(1, c.cacheWarmth + 0.045 * dtSeconds * 2),
        }));
      }
    },
    [setNodes, showNotice],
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
        selected: edge.id === selectedEdgeId,
        data: {
          ...edge.data,
          metrics: simulation.edges[edge.id],
          running,
        },
      })),
    [edges, simulation.edges, running, selectedEdgeId],
  );

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    const found = nodes.find((n) => n.id === selectedNodeId);
    if (!found) return null;
    const { metrics: _m, ...rest } = found.data;
    return { id: found.id, position: found.position, data: rest as InfraNodeData };
  }, [nodes, selectedNodeId]);

  const selectedEdge = useMemo<ArchEdge | null>(() => {
    if (!selectedEdgeId) return null;
    const found = edges.find((e) => e.id === selectedEdgeId);
    if (!found) return null;
    return {
      id: found.id,
      source: found.source,
      target: found.target,
      label: typeof found.data?.label === 'string' ? found.data.label : undefined,
      weight: edgeWeightsRef.current.get(found.id),
    };
  }, [edges, selectedEdgeId]);

  const nodeLabels = useMemo(
    () => Object.fromEntries(nodes.map((n) => [n.id, n.data.label])),
    [nodes],
  );

  const challengeEvaluation = useMemo(
    () => (activeChallenge ? evaluateChallenge(activeChallenge, simulation) : null),
    [activeChallenge, simulation],
  );

  const hasKilledDb = useMemo(
    () => nodes.some((n) => n.data.kind === 'db' && n.data.failed),
    [nodes],
  );

  const hasActiveCache = useMemo(
    () => nodes.some((n) => n.data.kind === 'cache' && !n.data.failed && n.data.replicas > 0),
    [nodes],
  );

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

  const loadTemplateInternal = useCallback(
    (id: string, trafficOverride?: number) => {
      const tpl = SIM_TEMPLATES.find((t) => t.id === id);
      if (!tpl) return;
      setActiveTemplateId(tpl.id);
      setArchName(tpl.name);
      edgeWeightsRef.current = new Map(tpl.edges.map((e) => [e.id, e.weight]));
      hpaCooldownsRef.current = {};
      setNodes(toFlowNodes(tpl.nodes));
      setEdges(toFlowEdges(tpl.edges));
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      simStateRef.current = createInitialSimState();
      const mult = trafficOverride ?? tpl.defaultTrafficMultiplier;
      const nextChaos: ChaosState = {
        trafficMultiplier: mult,
        cacheWarmth: 1,
        slowWorkers: false,
      };
      setChaos(nextChaos);
      setRunning(true);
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
      scheduleFitView();
    },
    [setNodes, setEdges, scheduleFitView],
  );

  const handleSelectTemplate = useCallback(
    (id: string) => {
      setActiveChallenge(null);
      loadTemplateInternal(id);
    },
    [loadTemplateInternal],
  );

  const handleStartChallenge = useCallback(
    (challenge: ChallengeSpec) => {
      setActiveChallenge(challenge);
      setChallengeModalOpen(false);
      loadTemplateInternal(challenge.templateId, challenge.trafficMultiplier);
      showNotice(`Challenge started: ${challenge.title}`);
    },
    [loadTemplateInternal, showNotice],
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
      setSelectedEdgeId(null);
      setSelectedNodeId(id);
      setPaletteOpen(false);
      if (window.innerWidth < 1024) setInspectorOpen(true);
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

  const handleUpdateEdge = useCallback(
    (id: string, patch: { label?: string; weight?: number | undefined }) => {
      if ('weight' in patch) {
        edgeWeightsRef.current.set(id, patch.weight);
      }
      setEdges((prev) =>
        prev.map((e) =>
          e.id === id
            ? {
                ...e,
                data: {
                  ...e.data,
                  ...(patch.label !== undefined ? { label: patch.label } : {}),
                },
              }
            : e,
        ),
      );
    },
    [setEdges],
  );

  const handleDeleteEdge = useCallback(
    (id: string) => {
      edgeWeightsRef.current.delete(id);
      setEdges((prev) => prev.filter((e) => e.id !== id));
      setSelectedEdgeId((cur) => (cur === id ? null : cur));
    },
    [setEdges],
  );

  const handleFocusNode = useCallback(
    (id: string) => {
      const found = nodes.find((n) => n.id === id);
      if (!found) return;
      setSelectedEdgeId(null);
      setSelectedNodeId(id);
      setCenter(found.position.x + 100, found.position.y + 60, { zoom: 1.0, duration: 350 });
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
    hpaCooldownsRef.current = {};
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
      showNotice('Share link copied to clipboard.');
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
    if (activeChallenge) {
      loadTemplateInternal(activeChallenge.templateId, activeChallenge.trafficMultiplier);
      return;
    }
    if (activeTemplateId === CUSTOM_TEMPLATE_ID) {
      edgeWeightsRef.current = new Map(initial.edges.map((e) => [e.id, e.weight]));
      hpaCooldownsRef.current = {};
      setNodes(toFlowNodes(initial.nodes));
      setEdges(toFlowEdges(initial.edges));
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      simStateRef.current = createInitialSimState();
      setChaos({
        trafficMultiplier: initial.trafficMultiplier,
        cacheWarmth: 1,
        slowWorkers: false,
      });
      scheduleFitView();
      return;
    }
    loadTemplateInternal(activeTemplateId);
  }, [
    activeChallenge,
    activeTemplateId,
    initial,
    setNodes,
    setEdges,
    loadTemplateInternal,
    scheduleFitView,
  ]);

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
        onOpenChallenges={() => setChallengeModalOpen(true)}
        hasActiveChallenge={Boolean(activeChallenge)}
        onTogglePalette={() => {
          setPaletteOpen((v) => !v);
          setInspectorOpen(false);
        }}
        onToggleInspector={() => {
          setInspectorOpen((v) => !v);
          setPaletteOpen(false);
        }}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Palette */}
        <div className="hidden h-full lg:flex">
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
        </div>

        {/* Mobile/Tablet Left Drawer */}
        {paletteOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="flex h-full flex-col bg-slate-950 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="border-b border-slate-800 px-3 pt-3 pb-2 md:hidden">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Template
                </label>
                <select
                  aria-label="Architecture template"
                  value={activeTemplateId}
                  onChange={(e) => {
                    handleSelectTemplate(e.target.value);
                    setPaletteOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  {activeTemplateId === CUSTOM_TEMPLATE_ID && (
                    <option value={CUSTOM_TEMPLATE_ID}>{archName} (Shared)</option>
                  )}
                  {SIM_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <LeftPalette
                onAddNode={handleAddNode}
                chaos={chaos}
                onSetTrafficMultiplier={(val) =>
                  setChaos((c) => ({ ...c, trafficMultiplier: val }))
                }
                onKillPrimaryDb={handleKillPrimaryDb}
                onFlushCache={handleFlushCache}
                onToggleSlowWorkers={() =>
                  setChaos((c) => ({ ...c, slowWorkers: !c.slowWorkers }))
                }
                onClearChaos={handleClearChaos}
                hasKilledDb={hasKilledDb}
                hasActiveCache={hasActiveCache}
                onCloseMobile={() => setPaletteOpen(false)}
              />
            </div>
            <div className="flex-1 bg-slate-950/60" onClick={() => setPaletteOpen(false)} />
          </div>
        )}

        <main ref={mainRef} className="relative min-w-0 flex-1">
          {activeChallenge && challengeEvaluation && (
            <ChallengeHud
              challenge={activeChallenge}
              evaluation={challengeEvaluation}
              onExit={() => setActiveChallenge(null)}
            />
          )}

          {notice && (
            <div
              className={`pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 rounded-lg border border-amber-500/40 bg-slate-900/95 px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg backdrop-blur ${
                activeChallenge ? 'bottom-4' : 'top-3'
              }`}
            >
              {notice}
            </div>
          )}

          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => {
              setSelectedEdgeId(null);
              setSelectedNodeId(node.id);
              if (window.innerWidth < 1024) setInspectorOpen(true);
            }}
            onEdgeClick={(_, edge) => {
              setSelectedNodeId(null);
              setSelectedEdgeId(edge.id);
              if (window.innerWidth < 1024) setInspectorOpen(true);
            }}
            onPaneClick={() => {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            minZoom={0.2}
            maxZoom={1.6}
            fitViewOptions={{ padding: 0.14 }}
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
            {canvasWide && (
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
            )}
          </ReactFlow>
        </main>

        {/* Desktop Right Inspector */}
        <div className="hidden h-full lg:flex">
          <RightInspector
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            nodeLabels={nodeLabels}
            simulation={simulation}
            onUpdateNode={handleUpdateNode}
            onDeleteNode={handleDeleteNode}
            onUpdateEdge={handleUpdateEdge}
            onDeleteEdge={handleDeleteEdge}
            onFocusNode={handleFocusNode}
          />
        </div>

        {/* Mobile/Tablet Right Drawer */}
        {inspectorOpen && (
          <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
            <div className="flex-1 bg-slate-950/60" onClick={() => setInspectorOpen(false)} />
            <div className="flex h-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <RightInspector
                selectedNode={selectedNode}
                selectedEdge={selectedEdge}
                nodeLabels={nodeLabels}
                simulation={simulation}
                onUpdateNode={handleUpdateNode}
                onDeleteNode={handleDeleteNode}
                onUpdateEdge={handleUpdateEdge}
                onDeleteEdge={handleDeleteEdge}
                onFocusNode={handleFocusNode}
                onCloseMobile={() => setInspectorOpen(false)}
              />
            </div>
          </div>
        )}
      </div>

      <BottomMetrics simulation={simulation} history={history} />

      <ChallengeModal
        open={challengeModalOpen}
        activeChallengeId={activeChallenge?.id ?? null}
        onClose={() => setChallengeModalOpen(false)}
        onStartChallenge={handleStartChallenge}
      />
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
