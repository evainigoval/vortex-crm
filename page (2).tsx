import { AppShell, DataState, PageHeading, Panel, StatusTag } from "../../components/app-shell";
import { numberValue, safeText, selectRows, shortDate } from "../../lib/supabase-rest";
type Row = Record<string, unknown>;

export default async function EventsPage() {
  const [events, scans, reviews] = await Promise.all([
    selectRows<Row>("v_event_attendance_summary", { order: "starts_at.desc", limit: "100" }),
    selectRows<Row>("qr_scans", { select: "scan_id,event_id,scanned_at", order: "scanned_at.desc", limit: "500" }),
    selectRows<Row>("review_queue", { select: "review_id,status,reason,created_at", status: "eq.open", order: "created_at.desc", limit: "100" }),
  ]);
  return <AppShell>
    <PageHeading eyebrow="EVENTS · QR CHECK-IN" title="Every run leaves a record." description="Free Friday and Sunday workouts are published as events. Synthetic QR scans resolve through credentials and create no duplicate attendance for a runner at the same event." />
    <DataState error={events.error || scans.error || reviews.error} />
    <div className="stats-grid stats-grid-three"><section className="stat-card"><span className="stat-label">EVENTS</span><strong>{events.rows.length}</strong></section><section className="stat-card"><span className="stat-label">RAW QR SCANS</span><strong>{scans.rows.length}</strong></section><section className="stat-card"><span className="stat-label">OPEN IDENTITY REVIEWS</span><strong>{reviews.rows.length}</strong></section></div>
    <Panel title="Event attendance"><div className="table-wrap"><table><thead><tr><th>Event</th><th>Type</th><th>Date</th><th>Location</th><th>Confirmed runners</th></tr></thead><tbody>
      {events.rows.map((row) => <tr key={String(row.event_id)}><td><strong>{safeText(row.name)}</strong><small>Event #{safeText(row.event_id)}</small></td><td><StatusTag>{safeText(row.event_type)}</StatusTag></td><td>{shortDate(row.starts_at)}</td><td>{safeText(row.location)}</td><td>{numberValue(row.confirmed_attendees)}</td></tr>)}
    </tbody></table></div></Panel>
    <Panel title="Check-in rule"><p className="panel-copy">The raw scan keeps the token, event and timestamp only. The protected credential table stores a token hash. Repeated scans are retained in the source history, while attendance is unique per contact and event. Revoked credentials cannot confirm attendance.</p></Panel>
  </AppShell>;
}
