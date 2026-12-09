import type { CSSProperties } from "react";
import type { SessionListRow } from "../api";
import { Highlight } from "../lib/highlight";
import { fmtDate, shortPath } from "../lib/format";
import { colorForProject } from "../lib/graphElements";

const clip = (s: string, n: number) => s.length > n ? s.slice(0, n - 1) + "…" : s;

export default function SessionList({ rows, selected, onSelect }:
  { rows: SessionListRow[]; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {rows.map(r => (
        <div key={r.sessionId} role="button" tabIndex={0} onClick={() => onSelect(r.sessionId)}
          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(r.sessionId); } }}
          className={`card session-card${selected === r.sessionId ? " selected" : ""}`}
          style={{ "--proj": colorForProject(r.projectPath) } as CSSProperties}>
          <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <span className="title">{r.title ?? r.aiTitle ?? clip(r.firstPrompt ?? r.sessionId, 90)}</span>
            {r.outcome && <span className={`badge ${r.outcome}`}>{r.outcome}</span>}
          </div>
          <div className="meta"><span>{shortPath(r.projectPath)}</span><span>{fmtDate(r.startedAt)}</span></div>
          {r.snippet && <div className="snippet"><Highlight text={r.snippet} /></div>}
        </div>
      ))}
    </div>
  );
}
