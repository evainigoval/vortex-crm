const phases = [
  { number: "01", name: "Data model", status: "In progress" },
  { number: "02", name: "Source data", status: "Planned" },
  { number: "03", name: "Identity resolution", status: "Planned" },
  { number: "04", name: "CRM screens", status: "Planned" },
];

export default function Home() {
  return (
    <main className="min-h-screen px-6 py-8 sm:px-10 lg:px-16">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-7xl flex-col">
        <header className="flex items-center justify-between border-b border-[var(--line)] pb-5">
          <a className="wordmark" href="/" aria-label="VORTEX home">
            VORTEX<span className="wordmark-dot">.</span>
          </a>
          <span className="top-label">RUN CLUB INTELLIGENCE</span>
        </header>

        <section className="grid flex-1 items-center gap-14 py-20 lg:grid-cols-[1.25fr_0.75fr]">
          <div>
            <p className="eyebrow"><span className="status-dot" /> PROJECT BUILD · 2026–27</p>
            <h1 className="mt-8 max-w-3xl text-5xl font-semibold leading-[0.98] tracking-[-0.06em] sm:text-7xl">
              One community.<br />
              <span className="accent-text">One source of truth.</span>
            </h1>
            <p className="mt-8 max-w-xl text-lg leading-8 text-[var(--muted)]">
              A CRM concept for a fictional Madrid run club, built in clear phases
              with synthetic data and an auditable identity rule.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <span className="pill">FICTIONAL DATA ONLY</span>
              <span className="pill">PUBLIC DEMO</span>
              <span className="pill">READ-ONLY</span>
            </div>
          </div>

          <aside className="phase-card" aria-label="Project phases">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="card-kicker">BUILD STATUS</p>
                <h2 className="mt-2 text-2xl font-medium tracking-tight">The foundation</h2>
              </div>
              <span className="phase-count">01 / 04</span>
            </div>
            <ol className="mt-8 divide-y divide-[var(--line)]">
              {phases.map((phase) => (
                <li className="phase-row" key={phase.number}>
                  <span className="phase-number">{phase.number}</span>
                  <span className="phase-name">{phase.name}</span>
                  <span className={phase.status === "In progress" ? "phase-state active" : "phase-state"}>
                    {phase.status}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-7 border-t border-[var(--line)] pt-5 text-sm leading-6 text-[var(--muted)]">
              This public page is the project scaffold. CRM data and features will
              appear only after each phase is implemented and checked.
            </p>
          </aside>
        </section>

        <footer className="flex flex-col gap-2 border-t border-[var(--line)] py-5 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>VORTEX CRM · INDIVIDUAL PROJECT</span>
          <span>All people, events and organisations will be fictional.</span>
        </footer>
      </div>
    </main>
  );
}
