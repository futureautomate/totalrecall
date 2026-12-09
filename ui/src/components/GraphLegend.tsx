export default function GraphLegend() {
  return <div className="legend">
    <span><i style={{ background: "var(--link)", borderRadius: "50%" }} />Session (colour = project, size = length)</span>
    <span><i style={{ background: "var(--graph-topic)", borderRadius: 3 }} />Topic (bigger = more sessions)</span>
    <span><i style={{ background: "var(--ok)", transform: "rotate(45deg) scale(.8)" }} />Project</span>
    <span>Click a session to show the files it edited</span>
  </div>;
}
