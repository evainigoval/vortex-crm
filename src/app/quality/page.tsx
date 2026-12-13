import { AppShell, DataState, PageHeading, Panel, StatCard, StatusTag } from "../../components/app-shell";
import { numberValue, safeText, selectRows } from "../../lib/supabase-rest";
type Row = Record<string, unknown>;

const ingestionLabels: Record<string, string> = {
  pass_1_email_exact: "Matched by email",
  pass_2_phone_exact_no_email: "Matched by phone",
  pass_3_same_phone_different_emails: "Conflicting details flagged",
  pass_4_review: "Sent for manual review",
  pass_5_new_contact: "New runner profiles",
  qr_token_binding: "QR codes matched to runners",
  attendance_confirmed: "Attendance confirmed",
  duplicate_or_invalid_scans_not_confirmed: "Duplicate or invalid scans",
};

function ingestionBreakdown(value: unknown): Array<[string, number]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>)
    .map(([key, count]) => [ingestionLabels[key] ?? key.replaceAll("_", " "), numberValue(count)] as [string, number])
    .filter(([, count]) => count > 0);
}

export default async function DataQualityPage() {
  const [metrics, registrations, scans, orders, reviews, runs] = await Promise.all([
    selectRows<Row>("v_quality_metrics", { order: "metric.asc", limit: "20" }),
    selectRows<Row>("community_registration", { select: "registration_id", limit: "1000" }),
    selectRows<Row>("qr_scans", { select: "scan_id", limit: "1000" }),
    selectRows<Row>("ticket_orders", { select: "order_id", limit: "1000" }),
    selectRows<Row>("review_queue", { status: "eq.open", order: "created_at.desc", limit: "100" }),
    selectRows<Row>("ingestion_run", { order: "started_at.desc", limit: "20" }),
  ]);
  const error = metrics.error || registrations.error || scans.error || orders.error || reviews.error || runs.error;
  const sourceTotal = registrations.rows.length + scans.rows.length + orders.rows.length;
  return <AppShell>
    <PageHeading eyebrow="GOVERNANCE · AUDIT" title="Data quality" description="Each metric is computed from the current database, shown with its denominator and a plain-language definition." />
    <DataState error={error} />
    <div className="stats-grid stats-grid-three">
      {metrics.rows.map((row) => <StatCard key={String(row.metric)} label={safeText(row.metric).toUpperCase()} value={`${numberValue(row.numerator).toLocaleString("en-GB")} / ${numberValue(row.denominator).toLocaleString("en-GB")}`} note={`${numberValue(row.percentage).toFixed(1)}% · numerator / denominator`} />)}
    </div>
    <Panel title="Metric definitions"><div className="table-wrap"><table><thead><tr><th>Metric</th><th>Numerator / denominator</th><th>Definition</th></tr></thead><tbody>
      {metrics.rows.map((row) => <tr key={String(row.metric)}><td><strong>{safeText(row.metric)}</strong></td><td>{numberValue(row.numerator)} / {numberValue(row.denominator)} ({numberValue(row.percentage).toFixed(1)}%)</td><td>{safeText(row.definition)}</td></tr>)}
    </tbody></table></div></Panel>
    <div className="two-column-grid">
      <Panel title="Source traceability"><dl className="detail-grid"><dt>Registration rows</dt><dd>{registrations.rows.length}</dd><dt>QR scan rows</dt><dd>{scans.rows.length}</dd><dt>Ticket order rows</dt><dd>{orders.rows.length}</dd><dt>Total raw source rows</dt><dd>{sourceTotal}</dd><dt>Open review cases</dt><dd>{reviews.rows.length}</dd></dl></Panel>
      <Panel title="Ingestion history">{runs.rows.length ? <div className="source-list">{runs.rows.map((run) => <div className="source-item" key={String(run.ingestion_run_id)}><strong>{safeText(run.source_name).replaceAll("_", " ")}</strong><span>{numberValue(run.rows_read).toLocaleString("en-GB")} source rows</span><div className="rule-steps" aria-label="Processing summary">{ingestionBreakdown(run.pass_counts).map(([label, count]) => <span key={label} style={{ display: "flex", justifyContent: "space-between", gap: ".75rem" }}><span style={{ border: 0, background: "transparent", padding: 0 }}>{label}</span><strong>{count.toLocaleString("en-GB")}</strong></span>)}</div><details className="definition"><summary>Technical audit details</summary><p>Source key: <code>{safeText(run.idempotency_key)}</code></p><p>Run ID: {safeText(run.ingestion_run_id)}</p></details></div>)}</div> : <StatusTag>No ingestion runs</StatusTag>}</Panel>
    </div>
  </AppShell>;
}
