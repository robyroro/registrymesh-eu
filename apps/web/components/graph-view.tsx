"use client";

import dagre from "@dagrejs/dagre";
import { useQuery } from "@tanstack/react-query";
import {
  Background,
  Controls,
  Edge,
  MiniMap,
  Node,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { toPng } from "html-to-image";
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FileJson,
  FileText,
  Filter,
  Focus,
  GitFork,
  LayoutGrid,
  MapPin,
  Network,
  Search,
  ShieldCheck,
  Table2,
  UserRound,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import {
  Badge,
  Card,
  ErrorState,
  Loading,
  PageHeader,
  SourceLink,
  VerificationLabel,
} from "./ui";

type GraphData = {
  nodes: {
    id: string;
    type: string;
    label: string;
    jurisdiction: string;
    confidence: number;
    review_state: string;
    source_count: number;
  }[];
  edges: {
    id: string;
    source: string;
    target: string;
    type: string;
    confidence: number;
    verification_status: string;
    creation_method: string;
    explanation: string;
    evidence: any[];
  }[];
  truncated: boolean;
  limits: any;
};
const nodeColor: Record<string, string> = {
  company: "#176ca4",
  person: "#7761b5",
  address: "#b07716",
  procurement: "#078b98",
  grant: "#23825b",
  trademark: "#b25c88",
  authority: "#536d7e",
  sanction: "#b33c3c",
};

function layout(
  data: GraphData,
  direction = "LR",
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: 38,
    ranksep: 85,
    marginx: 30,
    marginy: 30,
  });
  data.nodes.forEach((node) => g.setNode(node.id, { width: 170, height: 58 }));
  data.edges.forEach((edge) => g.setEdge(edge.source, edge.target));
  dagre.layout(g);
  return {
    nodes: data.nodes.map((item) => {
      const pos = g.node(item.id);
      return {
        id: item.id,
        position: { x: pos.x - 85, y: pos.y - 29 },
        data: { ...item, label: <GraphNode item={item} /> },
        style: { width: 170, border: 0, background: "transparent", padding: 0 },
      };
    }),
    edges: data.edges.map((item) => ({
      id: item.id,
      source: item.source,
      target: item.target,
      type: "smoothstep",
      label: item.type.replaceAll("_", " ").toLowerCase(),
      data: item,
      animated: item.verification_status === "unverified_inference",
      style: {
        stroke:
          item.verification_status === "unverified_inference"
            ? "#ae6d00"
            : "#8ca2b1",
        strokeWidth: 1.3,
        strokeDasharray:
          item.verification_status === "unverified_inference"
            ? "5 4"
            : undefined,
      },
      labelStyle: { fontSize: 8, fill: "#607283", fontWeight: 650 },
      labelBgStyle: { fill: "var(--surface)", fillOpacity: 0.9 },
    })),
  };
}
function GraphNode({ item }: { item: any }) {
  const Icon =
    item.type === "company"
      ? Building2
      : item.type === "person"
        ? UserRound
        : item.type === "address"
          ? MapPin
          : FileText;
  return (
    <div
      className="graph-node"
      style={
        {
          "--node-color": nodeColor[item.type] || "#607283",
        } as React.CSSProperties
      }
    >
      <span>
        <Icon />
      </span>
      <p>
        <b>{item.label}</b>
        <small>
          {item.type} · {item.jurisdiction} · {item.source_count} source
        </small>
      </p>
      {item.review_state.includes("unverified") && <AlertTriangle />}
    </div>
  );
}

export function GraphView() {
  return (
    <ReactFlowProvider>
      <GraphCanvas />
    </ReactFlowProvider>
  );
}
function GraphCanvas() {
  const params = useSearchParams();
  const root = params.get("root") || "";
  const [depth, setDepth] = useState(2);
  const [min, setMin] = useState(0.4);
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [table, setTable] = useState(false);
  const [direction, setDirection] = useState("LR");
  const canvas = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  const query = useQuery({
    queryKey: ["graph", root, depth, min, type],
    queryFn: () =>
      api<GraphData>(
        `/api/v1/graph?depth=${depth}&min_confidence=${min}&max_nodes=70${root ? `&root_id=${root}` : ""}${type ? `&entity_types=${type}` : ""}`,
      ),
  });
  const filteredData = useMemo(() => {
    if (!query.data || !search.trim()) return query.data;
    const matchingIds = new Set(
      query.data.nodes
        .filter((node) =>
          `${node.label} ${node.type} ${node.jurisdiction}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .map((node) => node.id),
    );
    const edges = query.data.edges.filter(
      (edge) => matchingIds.has(edge.source) || matchingIds.has(edge.target),
    );
    const visibleIds = new Set([
      ...matchingIds,
      ...edges.flatMap((edge) => [edge.source, edge.target]),
    ]);
    return {
      ...query.data,
      nodes: query.data.nodes.filter((node) => visibleIds.has(node.id)),
      edges,
    };
  }, [query.data, search]);
  const graph = useMemo(
    () =>
      filteredData ? layout(filteredData, direction) : { nodes: [], edges: [] },
    [filteredData, direction],
  );
  const download = (kind: "json" | "graphml") => {
    if (!query.data) return;
    let content = "",
      mime = "application/json",
      name = "registrymesh-graph.json";
    if (kind === "json") content = JSON.stringify(query.data, null, 2);
    else {
      mime = "application/xml";
      name = "registrymesh-graph.graphml";
      content = `<?xml version="1.0"?><graphml xmlns="http://graphml.graphdrawing.org/xmlns"><graph edgedefault="directed">${query.data.nodes.map((n) => `<node id="${n.id}"><data key="label">${escapeXml(n.label)}</data><data key="type">${n.type}</data></node>`).join("")}${query.data.edges.map((e) => `<edge id="${e.id}" source="${e.source}" target="${e.target}"><data key="type">${e.type}</data><data key="verification">${e.verification_status}</data></edge>`).join("")}</graph></graphml>`;
    }
    saveBlob(content, mime, name);
  };
  const png = async () => {
    if (!canvas.current) return;
    const url = await toPng(canvas.current, {
      backgroundColor:
        getComputedStyle(document.documentElement).getPropertyValue(
          "--surface",
        ) || "#fff",
      pixelRatio: 2,
      filter: (node) =>
        !(
          node instanceof HTMLElement &&
          node.classList.contains("react-flow__panel")
        ),
    });
    const anchor = document.createElement("a");
    anchor.download = "registrymesh-graph.png";
    anchor.href = url;
    anchor.click();
  };
  if (query.isLoading)
    return <Loading label="Building a bounded, provenance-aware graph…" />;
  if (!query.data) return <ErrorState />;
  return (
    <div data-page="graph-explorer">
      <PageHeader
        eyebrow="RELATIONSHIP ANALYSIS"
        title="Graph explorer"
        description="Expand a bounded neighborhood, inspect every edge, and keep unverified inferences visibly distinct."
        actions={
          <>
            <button
              className="secondary-button"
              onClick={() => setTable(!table)}
            >
              <Table2 />
              {table ? "Visual graph" : "Accessible table"}
            </button>
            <div className="split-button">
              <button onClick={() => download("json")}>
                <Download />
                Export
              </button>
              <button aria-label="Export options">
                <ChevronDown />
              </button>
              <div>
                <button onClick={() => download("json")}>
                  <FileJson />
                  JSON
                </button>
                <button onClick={() => download("graphml")}>
                  <Network />
                  GraphML
                </button>
                <button onClick={png}>
                  <Download />
                  PNG
                </button>
              </div>
            </div>
          </>
        }
      />
      <div className="graph-toolbar">
        <label>
          <Search />
          <input
            placeholder="Search within graph"
            aria-label="Search within graph"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          <GitFork />
          <select
            value={depth}
            onChange={(e) => setDepth(Number(e.target.value))}
            aria-label="Maximum depth"
          >
            <option value={1}>1 hop</option>
            <option value={2}>2 hops</option>
            <option value={3}>3 hops</option>
          </select>
        </label>
        <label>
          <Filter />
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label="Entity type"
          >
            <option value="">All entity types</option>
            <option value="company">Companies</option>
            <option value="person">People</option>
            <option value="address">Addresses</option>
            <option value="procurement">Procurement</option>
          </select>
        </label>
        <label className="range-filter">
          <span>Confidence ≥ {Math.round(min * 100)}%</span>
          <input
            type="range"
            min="0"
            max="1"
            step=".1"
            value={min}
            onChange={(e) => setMin(Number(e.target.value))}
          />
        </label>
        <button
          className="secondary-button"
          onClick={() => setDirection(direction === "LR" ? "TB" : "LR")}
        >
          <LayoutGrid />
          {direction === "LR" ? "Horizontal" : "Vertical"}
        </button>
      </div>
      {query.data.truncated && (
        <div className="graph-limit">
          <AlertTriangle />
          <b>Node safeguard reached.</b>
          <span>
            Refine the root or filters to continue; the browser never loads the
            entire workspace graph.
          </span>
        </div>
      )}
      <div className="graph-workspace">
        {table ? (
          <AccessibleGraph
            data={filteredData || query.data}
            onSelect={setSelected}
          />
        ) : (
          <div className="graph-canvas" ref={canvas}>
            <ReactFlow
              nodes={graph.nodes}
              edges={graph.edges}
              fitView
              minZoom={0.25}
              maxZoom={1.8}
              onEdgeClick={(_, edge) => setSelected(edge.data)}
              onNodeClick={(_, node) =>
                flow.fitView({ nodes: [node], duration: 400, padding: 2 })
              }
            >
              <Background gap={18} size={1} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => nodeColor[(n.data as any).type] || "#607283"}
                maskColor="rgba(15,31,42,.08)"
              />
              <Controls showInteractive={false} />
              <Panel position="top-left">
                <div className="graph-legend">
                  {Object.entries(nodeColor)
                    .slice(0, 6)
                    .map(([name, color]) => (
                      <span key={name}>
                        <i style={{ background: color }} />
                        {name}
                      </span>
                    ))}
                </div>
              </Panel>
              <Panel position="bottom-center">
                <div className="graph-status">
                  <ShieldCheck /> {query.data.nodes.length} nodes ·{" "}
                  {query.data.edges.length} sourced edges · depth {depth}
                </div>
              </Panel>
            </ReactFlow>
          </div>
        )}
        <aside className="graph-inspector">
          <div className="inspector-empty">
            <Focus />
            <b>Select a node or edge</b>
            <p>Evidence, verification, and source metadata will appear here.</p>
          </div>
          <div className="inspector-guide">
            <h3>Reading this graph</h3>
            <div>
              <span className="line solid" />
              <p>
                <b>Verified source</b>
                <small>Directly supported by a record</small>
              </p>
            </div>
            <div>
              <span className="line dashed" />
              <p>
                <b>Unverified inference</b>
                <small>Automated suggestion for review</small>
              </p>
            </div>
          </div>
        </aside>
      </div>
      {selected && (
        <EdgeDrawer edge={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

export function AccessibleGraph({
  data,
  onSelect,
}: {
  data: GraphData;
  onSelect: (e: any) => void;
}) {
  const map = Object.fromEntries(data.nodes.map((n) => [n.id, n]));
  return (
    <Card className="accessible-graph">
      <div className="card-header">
        <div>
          <h2>Graph relationship table</h2>
          <p>Keyboard-accessible alternative to the visual canvas</p>
        </div>
      </div>
      <div className="accessible-rows">
        {data.edges.map((edge) => (
          <button onClick={() => onSelect(edge)} key={edge.id}>
            <span>
              <b>{map[edge.source]?.label}</b>
              <small>{map[edge.source]?.type}</small>
            </span>
            <Badge
              tone={
                edge.verification_status === "unverified_inference"
                  ? "amber"
                  : "blue"
              }
            >
              {edge.type.replaceAll("_", " ")}
            </Badge>
            <span>
              <b>{map[edge.target]?.label}</b>
              <small>{map[edge.target]?.type}</small>
            </span>
            <VerificationLabel state={edge.verification_status} />
            <ChevronRight />
          </button>
        ))}
      </div>
    </Card>
  );
}
export function EdgeDrawer({
  edge,
  onClose,
}: {
  edge: any;
  onClose: () => void;
}) {
  return (
    <>
      <button
        className="drawer-scrim"
        aria-label="Close edge evidence"
        onClick={onClose}
      />
      <aside
        className="evidence-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Graph edge evidence"
        data-page="graph-edge-evidence"
      >
        <div className="drawer-header">
          <div>
            <p className="eyebrow">EDGE EVIDENCE</p>
            <h2>{edge.type.replaceAll("_", " ")}</h2>
          </div>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="drawer-body">
          <VerificationLabel state={edge.verification_status} />
          <div className="fact-box">
            <small>EXPLANATION</small>
            <b>{edge.explanation}</b>
          </div>
          {edge.verification_status === "unverified_inference" && (
            <div className="edge-warning">
              <AlertTriangle />
              <p>
                <b>Automated suggestion</b>
                <span>
                  This edge is not an established fact. Review the underlying
                  records before use.
                </span>
              </p>
            </div>
          )}
          <dl className="source-metadata">
            <div>
              <dt>Confidence</dt>
              <dd>{Math.round(edge.confidence * 100)}%</dd>
            </div>
            <div>
              <dt>Creation method</dt>
              <dd>{edge.creation_method}</dd>
            </div>
            <div>
              <dt>Supporting records</dt>
              <dd>{edge.evidence.length}</dd>
            </div>
          </dl>
          <h3>Supporting source records</h3>
          {edge.evidence.map((source: any) => (
            <SourceLink
              key={source.id}
              source={source}
              href={`/sources/${source.id}`}
            />
          ))}
          <div className="hash-box">
            <Database />
            <span>
              <small>PROVENANCE REQUIREMENT</small>
              <code>
                {edge.evidence.length
                  ? "Satisfied: source metadata attached"
                  : "Inference label required"}
              </code>
            </span>
          </div>
        </div>
        <div className="drawer-footer">
          <button className="secondary-button" onClick={onClose}>
            Close
          </button>
          <Link className="primary-button" href="/evidence">
            <ShieldCheck />
            Open evidence library
          </Link>
        </div>
      </aside>
    </>
  );
}
function escapeXml(value: string) {
  return value.replace(
    /[<>&'"]/g,
    (char) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[char]!,
  );
}
function saveBlob(content: string, mime: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
