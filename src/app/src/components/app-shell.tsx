import type { ReactNode } from "react";

const navigation = [
  ["Overview", "/"],
  ["Runners", "/runners"],
  ["Events & check-in", "/events"],
  ["Brand partners", "/brands"],
  ["Segments", "/segments"],
  ["Data quality", "/quality"],
  ["Methodology", "/methodology"],
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-frame">
      <aside className="sidebar">
        <a className="wordmark" href="/">VORTEX<span className="wordmark-dot">.</span></a>
        <p className="sidebar-caption">RUN CLUB INTELLIGENCE</p>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(([label, href]) => <a href={href} key={href}>{label}</a>)}
        </nav>
        <div className="sidebar-bottom">
          <span className="status-dot" /> SYNTHETIC DATA ONLY
          <p>Public demo - Read only</p>
        </div>
      </aside>
      <div className="content-frame">
        <header className="mobile-header"><a className="wordmark" href="/">VORTEX<span className="wordmark-dot">.</span></a><span>RUN CLUB INTELLIGENCE</span></header>
        <main className="content-main">{children}</main>
        <footer className="app-footer"><span>VORTEX CRM - INDIVIDUAL PROJECT</span><span>All people, events and organisations are fictional.</span></footer>
      </div>
    </div>
  );
}

export function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="page-heading"><p className="eyebrow"><span className="status-dot" />{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>;
}

export function StatCard({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return <section className="stat-card"><span className="stat-label">{label}</span><strong>{value}</strong>{note && <span className="stat-note">{note}</span>}</section>;
}

export function DataState({ error, empty, children }: { error: string | null; empty?: boolean; children?: ReactNode }) {
  if (error) return <div className="notice notice-warn"><strong>Database connection needed</strong><p>{error}</p></div>;
  if (empty) return <div className="notice"><strong>No rows yet</strong><p>Run the documented database pipeline, then refresh this page.</p></div>;
  return children ? <>{children}</> : null;
}

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="panel"><div className="panel-heading"><h2>{title}</h2>{action}</div>{children}</section>;
}

export function StatusTag({ children }: { children: ReactNode }) {
  return <span className="tag">{children}</span>;
}
import type { ReactNode } from "react";


