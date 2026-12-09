import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, type Filters, type ProjectStat, type SessionListRow } from "../api";
import { useDebounce } from "../hooks/useDebounce";
import FilterBar from "../components/FilterBar";
import SessionList from "../components/SessionList";
import DigestPanel from "../components/DigestPanel";

export default function SessionsPage() {
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const dq = useDebounce(q, 250);
  const [filters, setFilters] = useState<Filters>({ project: sp.get("project") ?? undefined });
  const [projects, setProjects] = useState<ProjectStat[]>([]);
  const [rows, setRows] = useState<SessionListRow[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<string | null>(sp.get("session"));
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const reqId = useRef(0);
  useEffect(() => { api.projects().then(setProjects).catch(() => {}); }, []);
  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true); setErr(null);
    api.sessions({ ...filters, q: dq || undefined, limit: 100 })
      .then(r => { if (id === reqId.current) { setRows(r.rows); setTotal(r.total); } })
      .catch(e => { if (id === reqId.current) setErr(e.message); })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, [dq, filters]);

  function loadMore() {
    // Snapshot the request id (rather than bumping it) so this "append" fetch
    // is guarded by the same query/filters the primary effect is currently on:
    // if the user changes the query/filters before this resolves, reqId.current
    // will have moved on and the stale page must be dropped.
    const id = reqId.current;
    const offset = rows.length;
    setLoadingMore(true);
    api.sessions({ ...filters, q: dq || undefined, limit: 100, offset })
      .then(r => { if (id === reqId.current) setRows(prev => [...prev, ...r.rows]); })
      .catch(e => { if (id === reqId.current) setErr(e.message); })
      .finally(() => { if (id === reqId.current) setLoadingMore(false); });
  }
  useEffect(() => {
    const next = new URLSearchParams(); if (dq) next.set("q", dq); if (filters.project) next.set("project", filters.project);
    if (selected) next.set("session", selected); setSp(next, { replace: true });
  }, [dq, filters.project, selected]);

  const emptyDb = !loading && !dq && !filters.project && !filters.outcome && !filters.from && !filters.to && total === 0;
  return (
    <div>
      <h2 className="page-title">Sessions</h2>
      <p className="page-lede">Every Claude Code session on this machine, summarised. Search what was built, decided or fixed.</p>
      <input className="input search" placeholder="Search past sessions: a bug, a decision, a library…" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 12 }} />
      <FilterBar value={filters} onChange={setFilters} projects={projects} />
      {err && <p className="muted">Error: {err}</p>}
      {emptyDb ? (
        <div className="empty"><p>No sessions indexed yet.</p><p>Run <code>totalrecall backfill</code> to index your Claude Code history, then refresh.</p></div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: selected ? "minmax(0, 1fr) 440px" : "1fr", gap: 16 }}>
          <div>
            <p className="muted" style={{ fontSize: 13 }}>
              {loading ? "Loading…" : rows.length < total
                ? `Showing ${rows.length} of ${total}${dq ? " matching" : ""}`
                : `${total} session${total === 1 ? "" : "s"}${dq ? " matching" : ""}`}
            </p>
            <SessionList rows={rows} selected={selected} onSelect={setSelected} />
            {!loading && rows.length < total && (
              <div style={{ textAlign: "center", marginTop: 12 }}>
                <button className="btn" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </div>
          <DigestPanel sessionId={selected} onClose={() => setSelected(null)} onNavigate={setSelected}
            onTopic={t => { setQ(t); }} />
        </div>
      )}
    </div>
  );
}
