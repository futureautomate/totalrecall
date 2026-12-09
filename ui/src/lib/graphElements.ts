import type { ElementDefinition } from "cytoscape";
import type { GraphNode, GraphEdge, SessionDetail } from "../api";

// Mid-saturation hues that read on both the night-blue and the light background.
const PALETTE = ["#6f9bff", "#4fd1a5", "#e8a33d", "#ef6f7b", "#a98bff", "#3fc3d9", "#e27fc0", "#9ccf4a", "#f08a4b", "#5bb4f0"];
export function colorForProject(project: string): string {
  let h = 0; for (const ch of project) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Drop topics linked to fewer than `minSessions` sessions (and their edges). Most topics are one-offs that add clutter, not links. */
export function pruneTopics(nodes: GraphNode[], edges: GraphEdge[], minSessions: number): { nodes: GraphNode[]; edges: GraphEdge[] } {
  if (minSessions <= 1) return { nodes, edges };
  const uses = new Map<string, number>();
  for (const e of edges) if (e.kind === "about") uses.set(e.target, (uses.get(e.target) ?? 0) + 1);
  const keep = (id: string) => (uses.get(id) ?? 0) >= minSessions;
  return {
    nodes: nodes.filter(n => n.type !== "topic" || keep(n.id)),
    edges: edges.filter(e => e.kind !== "about" || keep(e.target)),
  };
}

export function toElements(nodes: GraphNode[], edges: GraphEdge[]): ElementDefinition[] {
  const degree = new Map<string, number>();
  for (const e of edges) { degree.set(e.target, (degree.get(e.target) ?? 0) + 1); }
  const els: ElementDefinition[] = nodes.map(n => {
    const size = n.type === "session" ? 14 + Math.min(40, Math.log2(1 + (n.messageCount ?? 1)) * 4)
      : n.type === "topic" ? 16 + Math.min(40, (degree.get(n.id) ?? 0) * 3) : 22;
    return { data: { id: n.id, label: n.label, size, project: n.project, outcome: n.outcome, startedAt: n.startedAt,
      color: n.type === "session" && n.project ? colorForProject(n.project) : n.type === "project" ? colorForProject(n.id.replace(/^project:/, "")) : undefined },
      classes: n.type };
  });
  for (const e of edges) els.push({ data: { id: `${e.source}->${e.target}`, source: e.source, target: e.target }, classes: e.kind });
  return els;
}

export function fileElementsFor(s: Pick<SessionDetail, "sessionId" | "filesEdited">): ElementDefinition[] {
  const els: ElementDefinition[] = [];
  const seen = new Set<string>();
  for (const f of s.filesEdited) {
    if (seen.has(f)) continue; seen.add(f);
    const id = `file:${f}`;
    els.push({ data: { id, label: f.split(/[\\/]/).pop() ?? f, size: 10, title: f }, classes: "file" });
    els.push({ data: { id: `${s.sessionId}->${id}`, source: s.sessionId, target: id }, classes: "touched" });
  }
  return els;
}
