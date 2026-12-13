import { AppShell, DataState, PageHeading, Panel, StatCard } from "../../components/app-shell";
import { numberValue, safeText, selectRows } from "../../lib/supabase-rest";
type Row = Record<string, unknown>;

export default async function SegmentsPage() {
  const [definitions, freeToPaid, winback] = await Promise.all([
    selectRows<Row>("segment_definition", { order: "name.asc", limit: "20" }),
    selectRows<Row>("v_free_to_paid_segment", { limit: "1000" }),
    selectRows<Row>("v_winback_segment", { limit: "1000" }),
  ]);
  const errors = definitions.error || freeToPaid.error || winback.error;
  const definitionsByName = new Map(definitions.rows.map((row) => [String(row.name), row.definition]));
  return <AppShell>
    <PageHeading eyebrow="ACTIVATION · LIVE RULES" title="Segments" description="These are saved definitions, not frozen contact lists. Counts are evaluated from current source activity and always suppress contacts without current marketing-email consent." />
    <DataState error={errors} />
    <div className="stats-grid stats-grid-two"><StatCard label="FREE-TO-PAID RUNNERS" value={freeToPaid.rows.length} note="3+ free runs in 60 days; no completed paid order" /><StatCard label="WIN-BACK RUNNERS" value={winback.rows.length} note="Historical attendance; none in the last 45 days" /></div>
    <div className="two-column-grid">
      <Panel title="Free-to-paid journey"><p className="panel-copy">Trigger: the third qualifying free-run attendance. Entry requires three confirmed free runs in the previous 60 days and zero completed paid purchases. Current purpose-specific email consent is mandatory.</p><p className="panel-copy">Exclusions: no current consent, no usable email, or an existing completed paid purchase. Assign a deterministic 10% control group by contact ID; measure first completed paid purchase within 30 days. No messages are sent by this demo.</p><a className="button-primary" href="/api/segments/free-to-paid">Export consented audience CSV</a><details className="definition"><summary>Saved rule definition</summary><pre>{JSON.stringify(definitionsByName.get("Free-to-paid runners") ?? { view: "v_free_to_paid_segment" }, null, 2)}</pre></details></Panel>
      <Panel title="Win-back"><p className="panel-copy">Audience: at least one historical confirmed attendance and no confirmed attendance in the previous 45 days. Current marketing-email consent and a usable email are required.</p><a className="button-secondary" href="/api/segments/winback">Export consented audience CSV</a><details className="definition"><summary>Saved rule definition</summary><pre>{JSON.stringify(definitionsByName.get("Win-back runners") ?? { view: "v_winback_segment" }, null, 2)}</pre></details></Panel>
    </div>
    <Panel title="Measurement"><p className="panel-copy">For the free-to-paid journey, compare 30-day first-purchase conversion for the eligible group against the deterministic 10% control. Suppress withdrawals immediately and do not send real communications from this public demo.</p><p className="muted-copy">Saved definitions: {definitions.rows.length} · Live free-to-paid: {numberValue(freeToPaid.rows.length)} · Live win-back: {numberValue(winback.rows.length)}</p></Panel>
  </AppShell>;
}
