import { NavLink, Route, Routes, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect, useState } from "react";
import SessionsPage from "./pages/SessionsPage";
import ProjectsPage from "./pages/ProjectsPage";
import StatusBar from "./components/StatusBar";

// Cytoscape is the heaviest dependency; only load it when the graph is opened.
const GraphPage = lazy(() => import("./pages/GraphPage"));

function BrandMark() {
  // Three remembered sessions linked into one constellation, one of them recalled (accent).
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 22 L15 9 L25 17 L7 22" fill="none" stroke="var(--faint)" strokeWidth="1.4" />
      <circle cx="7" cy="22" r="3" fill="var(--link)" />
      <circle cx="25" cy="17" r="3" fill="var(--ok)" />
      <circle cx="15" cy="9" r="4.2" fill="var(--accent)" />
    </svg>
  );
}

export default function App() {
  const [theme, setTheme] = useState<"dark" | "light">(() => (localStorage.getItem("tr-theme") as any) || "dark");
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("tr-theme", theme); }, [theme]);
  return (
    <div className="shell">
      <nav className="nav">
        <div className="brand"><BrandMark /><div><span className="brand-name">TotalRecall</span><span className="brand-sub">memory for Claude Code</span></div></div>
        <NavLink to="/sessions">Sessions</NavLink>
        <NavLink to="/graph">Graph</NavLink>
        <NavLink to="/projects">Projects</NavLink>
        <div style={{ flex: 1 }} />
        <button className="btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </button>
      </nav>
      <main className="main">
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Navigate to="/sessions" replace />} />
            <Route path="/sessions" element={<SessionsPage />} />
            <Route path="/graph" element={<GraphPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
          </Routes>
        </Suspense>
      </main>
      <StatusBar />
    </div>
  );
}
