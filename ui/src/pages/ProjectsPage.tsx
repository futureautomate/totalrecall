import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, type ProjectStat } from "../api";
import { fmtDate, shortPath } from "../lib/format";
import { colorForProject } from "../lib/graphElements";

export default function ProjectsPage() {
  const [rows, setRows] = useState<ProjectStat[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const nav = useNavigate();
  useEffect(() => { api.projects().then(setRows).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="muted">Couldn't load projects: {err}</p>;
  if (!rows) return <p className="muted">Loading…</p>;
  if (rows.length === 0) return <div className="empty"><p>No projects indexed yet.</p><p>Run <code>totalrecall backfill</code>.</p></div>;
  const open = (p: ProjectStat) => nav(`/sessions?project=${encodeURIComponent(p.projectPath)}`);
  return (
    <div>
      <h2 className="page-title">Projects</h2>
      <p className="page-lede">{rows.length} folders Claude has worked in. Open one to see its sessions.</p>
      <table className="proj-table">
        <thead><tr><th>Project</th><th>Sessions</th><th>Last active</th><th style={{ width: 200 }}>Summarised</th><th>Main topics</th></tr></thead>
        <tbody>{rows.map(p => {
          const pct = p.sessionCount ? Math.round((p.digested / p.sessionCount) * 100) : 0;
          return (
            <tr key={p.projectPath} role="button" tabIndex={0} onClick={() => open(p)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(p); } }}>
              <td title={p.projectPath}><span className="proj-dot" style={{ background: colorForProject(p.projectPath) }} /><strong>{shortPath(p.projectPath)}</strong>
                <div className="muted" style={{ fontSize: 12, marginLeft: 18 }}>{p.projectPath}</div></td>
              <td><strong>{p.sessionCount}</strong></td>
              <td className="muted" style={{ fontSize: 13 }}>{fmtDate(p.lastActivity)}</td>
              <td><span className="muted" style={{ fontSize: 12 }}>{pct}%{p.pending + p.failed > 0 ? `, ${p.pending + p.failed} waiting` : ""}</span>
                <div className="meter"><div style={{ width: `${pct}%` }} /></div></td>
              <td><div className="row" style={{ gap: 6 }}>{p.topTopics.map(t => <span key={t} className="badge">{t}</span>)}</div></td>
            </tr>);
        })}</tbody>
      </table>
    </div>
  );
}
