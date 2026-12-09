import { useEffect, useRef, useState } from "react";
import cytoscape, { type Core } from "cytoscape";
import fcose from "cytoscape-fcose";
import { api, type Filters, type ProjectStat } from "../api";
import FilterBar from "../components/FilterBar";
import DigestPanel from "../components/DigestPanel";
import GraphLegend from "../components/GraphLegend";
import { toElements, fileElementsFor, pruneTopics } from "../lib/graphElements";
import { shortPath } from "../lib/format";

cytoscape.use(fcose);

// fcose is a spectral + force layout: an order of magnitude faster than cose on ~500 nodes.
const LAYOUT = { name: "fcose", quality: "default", animate: false, randomize: true, packComponents: true,
  nodeRepulsion: 4500, idealEdgeLength: 45, edgeElasticity: 0.45, gravity: 0.25, gravityRange: 1.6, numIter: 2500, nodeSeparation: 40, tile: true } as const;

function graphStyle(): cytoscape.StylesheetJson {
  const v = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const edge = v("--graph-edge"), topic = v("--graph-topic"), label = v("--graph-label"), bg = v("--panel"), accent = v("--accent");
  const fade = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.25;
  return [
    { selector: "node", style: { label: "data(label)", "font-family": "Manrope Variable, sans-serif", "font-size": 10, color: label,
      "text-wrap": "ellipsis", "text-max-width": "150px", "text-valign": "bottom", "text-margin-y": 5,
      "min-zoomed-font-size": 9, width: "data(size)", height: "data(size)" } },
    { selector: "node.session", style: { "background-color": "data(color)", "border-width": 2, "border-color": bg } },
    // Topics are the anchors that link sessions together; they keep their labels at every zoom level.
    { selector: "node.topic", style: { "background-color": topic, shape: "round-rectangle", width: "label", height: 22, padding: "6px",
      "font-size": "mapData(size, 16, 56, 11, 19)", "font-weight": 650, color: bg, "text-valign": "center", "text-halign": "center",
      "text-max-width": "200px", "min-zoomed-font-size": 0, "text-margin-y": 0 } },
    { selector: "node.project", style: { "background-color": "data(color)", shape: "diamond", "font-size": 12, "font-weight": 650,
      color: "data(color)", "min-zoomed-font-size": 5 } },
    { selector: "node.file", style: { "background-color": label, shape: "rectangle", "min-zoomed-font-size": 0 } },
    { selector: "edge", style: { width: 1, "line-color": edge, "curve-style": "haystack", "haystack-radius": 0.3, opacity: 0.7 } },
    { selector: "edge.in_project", style: { "line-style": "dashed", opacity: 0.45 } },
    { selector: "edge.touched", style: { "line-color": label, opacity: 0.6 } },
    // Hover and focus both lift a neighbourhood (labels on, amber links); only focus (a clicked topic) dims the rest.
    { selector: ".hover, .hl", style: { "min-zoomed-font-size": 0, "z-index": 10 } },
    { selector: "edge.hover, edge.hl", style: { "line-color": accent, opacity: 1, width: 1.5 } },
    { selector: "node:selected", style: { "border-width": 3, "border-color": accent } },
    { selector: ".faded", style: { opacity: 0.2, "text-opacity": 0 } },
    // Ease opacity changes so focusing a topic fades the map rather than cutting it.
    { selector: "node, edge", style: { "transition-property": "opacity, text-opacity", "transition-duration": fade } as any },
  ];
}

export default function GraphPage() {
  const ref = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const [filters, setFilters] = useState<Filters>({});
  const [projects, setProjects] = useState<ProjectStat[]>([]);
  const [showProjects, setShowProjects] = useState(true);
  const [minTopic, setMinTopic] = useState(2);
  const [selected, setSelected] = useState<string | null>(null);
  const [count, setCount] = useState({ sessions: 0, topics: 0 });
  const [loading, setLoading] = useState(true);
  const [empty, setEmpty] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const expanded = useRef(new Set<string>());
  const focused = useRef(false); // a topic was clicked: keep its neighbourhood lit until the background is clicked
  const reqId = useRef(0);

  useEffect(() => { api.projects().then(setProjects).catch(() => {}); }, []);

  useEffect(() => {
    if (!ref.current) return;
    const cy = cytoscape({ container: ref.current, style: graphStyle(), wheelSensitivity: 0.25, textureOnViewport: true, minZoom: 0.05, maxZoom: 3 });
    cyRef.current = cy;
    const light = (n: cytoscape.NodeSingular) => {
      cy.elements().addClass("faded").removeClass("hl");
      n.closedNeighborhood().removeClass("faded").addClass("hl");
    };
    const clear = () => cy.elements().removeClass("faded hl");
    // Hover only lifts the node's own links (nothing else changes), after a short pause so
    // sweeping the cursor across the map doesn't flicker.
    let hoverTimer: ReturnType<typeof setTimeout> | undefined;
    const unhover = () => { clearTimeout(hoverTimer); cy.elements(".hover").removeClass("hover"); };
    cy.on("mouseover", "node", ev => {
      unhover();
      hoverTimer = setTimeout(() => ev.target.closedNeighborhood().addClass("hover"), 120);
    });
    cy.on("mouseout", "node", unhover);
    // Leaving the canvas straight off a node fires no node mouseout, so clear here too.
    const onLeave = unhover;
    ref.current.addEventListener("mouseleave", onLeave);
    cy.on("tap", "node.session", async (ev) => {
      const id = ev.target.id();
      setSelected(id);
      // Wait for the panel to open and the canvas to resize, then glide the session to the middle.
      setTimeout(() => cy.animate({ center: { eles: ev.target } }, { duration: 350 }), 60);
      if (expanded.current.has(id)) {
        cy.remove(cy.$(`edge[source = "${id}"].touched`).connectedNodes(".file").filter(n => n.connectedEdges().length <= 1));
        cy.remove(cy.$(`edge[source = "${id}"].touched`));
        expanded.current.delete(id);
        return;
      }
      try {
        const d = await api.session(id);
        const added = cy.add(fileElementsFor(d));
        expanded.current.add(id);
        // Fan the new file nodes out in a ring around their session; the rest of the map stays put.
        const c = ev.target.position(), files = added.nodes(), r = 60 + files.length * 6;
        files.forEach((n, i) => {
          const a = (2 * Math.PI * i) / files.length - Math.PI / 2;
          n.position({ ...c });
          n.animate({ position: { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) } }, { duration: 300 });
        });
      } catch (e: any) {
        setErr(e.message);
      }
    });
    cy.on("tap", "node.topic", (ev) => { focused.current = true; light(ev.target); });
    cy.on("tap", (ev) => { if (ev.target === cy) { focused.current = false; clear(); } });
    // Re-read colours when the theme toggles.
    const mo = new MutationObserver(() => cy.style(graphStyle()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const el = ref.current;
    // The canvas narrows when the session panel opens; tell cytoscape so it doesn't stretch the drawing.
    const ro = new ResizeObserver(() => cy.resize());
    ro.observe(el);
    return () => { mo.disconnect(); ro.disconnect(); el.removeEventListener("mouseleave", onLeave); cy.destroy(); cyRef.current = null; };
  }, []);

  useEffect(() => {
    const cy = cyRef.current; if (!cy) return;
    const id = ++reqId.current;
    setErr(null); setLoading(true);
    api.graph(filters).then(g => {
      if (id !== reqId.current) return;
      let { nodes, edges } = pruneTopics(g.nodes, g.edges, minTopic);
      if (!showProjects) { nodes = nodes.filter(n => n.type !== "project"); edges = edges.filter(e => e.kind !== "in_project"); }
      nodes = nodes.map(n => n.type === "project" ? { ...n, label: shortPath(n.label) } : n);
      expanded.current.clear(); focused.current = false;
      cy.elements().remove();
      cy.add(toElements(nodes, edges));
      setCount({ sessions: nodes.filter(n => n.type === "session").length, topics: nodes.filter(n => n.type === "topic").length });
      setEmpty(nodes.length === 0);
      // Yield one frame so the "Arranging…" overlay paints before the (synchronous) layout runs.
      setTimeout(() => {
        if (id !== reqId.current) return;
        cy.layout(LAYOUT as any).run();
        cy.fit(undefined, 24);
        setLoading(false);
      }, 30);
    }).catch(e => { if (id === reqId.current) { setErr(e.message); setLoading(false); } });
  }, [filters, showProjects, minTopic]);

  return (
    <div style={{ display: "grid", gridTemplateRows: "auto auto 1fr", height: "calc(100vh - 100px)", gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <h2 className="page-title">Graph</h2>
          <p className="page-lede" style={{ margin: 0 }}>{count.sessions} sessions linked through {count.topics} shared topics. Hover to trace links, click a topic to focus it.</p>
        </div>
        <div className="graph-tools">
          <label>Topics shared by
            <select className="input" style={{ marginLeft: 6 }} value={minTopic} onChange={e => setMinTopic(Number(e.target.value))}>
              <option value={1}>any session</option><option value={2}>2+ sessions</option><option value={3}>3+ sessions</option><option value={5}>5+ sessions</option>
            </select>
          </label>
          <label><input type="checkbox" checked={showProjects} onChange={e => setShowProjects(e.target.checked)} /> Projects</label>
          <button className="btn" onClick={() => { const cy = cyRef.current; if (cy) { cy.layout(LAYOUT as any).run(); cy.fit(undefined, 24); } }}>Re-arrange</button>
        </div>
      </div>
      <div><FilterBar value={filters} onChange={setFilters} projects={projects} /><GraphLegend />
        {err && <p className="muted">Couldn't load the graph: {err}</p>}</div>
      <div style={{ display: "grid", gridTemplateColumns: selected ? "1fr 420px" : "1fr", gap: 14, minHeight: 0 }}>
        <div className="card graph-wrap">
          <div ref={ref} style={{ position: "absolute", inset: 0 }} />
          {loading && !empty && <div className="graph-overlay">Arranging the map…</div>}
          {empty && <div className="empty" style={{ position: "absolute", inset: 0 }}><p>Nothing to draw yet.</p><p>Digested sessions carry topics. Run <code>totalrecall backfill</code> or clear the filters.</p></div>}
        </div>
        <DigestPanel sessionId={selected} onClose={() => setSelected(null)} onNavigate={id => { setSelected(id); cyRef.current?.$id(id).select(); }}
          onTopic={t => {
            const cy = cyRef.current; if (!cy) return;
            const n = cy.$id("topic:" + t);
            if (n.nonempty()) { focused.current = true; cy.elements().addClass("faded").removeClass("hl"); n.closedNeighborhood().removeClass("faded").addClass("hl"); }
          }} />
      </div>
    </div>
  );
}
