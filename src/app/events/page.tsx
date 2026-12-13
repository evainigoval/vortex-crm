import { AppShell, DataState, PageHeading, Panel, StatusTag } from "../../components/app-shell";
import { euro, numberValue, safeText, selectRows, shortDate } from "../../lib/supabase-rest";
type Row = Record<string, unknown>;

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const get = (key: string) => Array.isArray(params[key]) ? params[key]![0] : params[key];
  const q = (get("q") || "").trim().toLowerCase();
  const type = get("type") || "";
  const [events, scans, reviews, orders] = await Promise.all([
    selectRows<Row>("v_event_attendance_summary", { order: "starts_at.desc", limit: "100" }),
    selectRows<Row>("qr_scans", { select: "scan_id,event_id,scanned_at", order: "scanned_at.desc", limit: "500" }),
    selectRows<Row>("review_queue", { select: "review_id,status,reason,created_at", status: "eq.open", order: "created_at.desc", limit: "100" }),
    selectRows<Row>("ticket_orders", { select: "order_id,event_id,amount_eur,payment_status", payment_status: "eq.completed", limit: "1000" }),
  ]);
  const filtered = events.rows.filter((event) => (!type || event.event_type === type) && (!q || [event.name,event.location,event.event_id].some((x) => String(x ?? "").toLowerCase().includes(q))));
  const revenue = orders.rows.reduce((sum, row) => sum + numberValue(row.amount_eur), 0);
  const eventRevenue = (id: unknown) => orders.rows.filter((row) => String(row.event_id) === String(id)).reduce((sum, row) => sum + numberValue(row.amount_eur), 0);
  return <AppShell>
    <PageHeading eyebrow="COMMUNITY · EVENTS & ATTENDANCE" title="Every run leaves a record." description="Browse Friday club runs, Sunday long runs and paid community experiences. Attendance and ticket totals come from the fictional registration, QR-scan and order sources." />
    <DataState error={events.error || scans.error || reviews.error || orders.error} />
    <div className="stats-grid stats-grid-three"><section className="stat-card"><span className="stat-label">PUBLISHED SESSIONS</span><strong>{events.rows.length}</strong><span className="stat-note">Free runs + paid experiences</span></section><section className="stat-card"><span className="stat-label">QR SCAN RECORDS</span><strong>{scans.rows.length}</strong><span className="stat-note">Raw scan log retains repeats</span></section><section className="stat-card"><span className="stat-label">PAID EVENT TICKETS</span><strong>{euro(revenue)}</strong><span className="stat-note">{orders.rows.length} completed fictional orders</span></section></div>
    <Panel title={filtered.length + " sessions in the event calendar"}>
      <form className="search-form" action="/events"><input name="q" defaultValue={get("q") || ""} placeholder="Search event or location" aria-label="Search events" /><select name="type" defaultValue={type} aria-label="Filter event type"><option value="">All formats</option><option value="free_run">Free club runs</option><option value="paid_event">Paid experiences</option></select><button type="submit">Filter calendar</button></form>
      <div className="table-wrap"><table><thead><tr><th>Session</th><th>Date</th><th>Format</th><th>Location</th><th>Checked in</th><th>Ticket sales</th></tr></thead><tbody>
      {filtered.map((row) => <tr key={String(row.event_id)}><td><strong>{safeText(row.name)}</strong><small>Event VX-{String(row.event_id).padStart(3, "0")}</small></td><td>{shortDate(row.starts_at)}</td><td><StatusTag>{row.event_type === "paid_event" ? "ticketed" : "free run"}</StatusTag></td><td>{safeText(row.location)}</td><td>{numberValue(row.confirmed_attendees)}</td><td>{row.event_type === "paid_event" ? euro(eventRevenue(row.event_id)) : "—"}</td></tr>)}
      </tbody></table></div>
      {!filtered.length && <div className="empty-row">No sessions match those filters.</div>}
    </Panel>
    <div className="two-column-grid">
      <Panel title="Check-in integrity"><p className="panel-copy">Each raw QR scan is retained for audit. Attendance counts each runner once per event, even when a QR is scanned more than once. The scan record itself contains no email.</p><div className="notice"><strong>{reviews.rows.length} identity reviews open</strong><p>Ambiguous name-and-city matches stay in the review queue instead of being silently merged.</p></div></Panel>
      <Panel title="Ticket revenue rule"><p className="panel-copy">Paid attendance is reported from completed orders only. Pending, cancelled and refunded orders are excluded from revenue totals. Ticket revenue is kept separate from sponsor investment.</p><a className="text-link" href="/brands">See sponsor value →</a></Panel>
    </div>
  </AppShell>;
}
