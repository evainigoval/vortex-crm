import { AppShell, DataState, PageHeading, Panel, StatCard, StatusTag } from "../components/app-shell";
import { euro, numberValue, safeText, selectRows, shortDate } from "../lib/supabase-rest";

type Row = Record<string, unknown>;

export default async function OverviewPage() {
  const [contacts, events, quality, brands, orders, freeToPaid, winback] = await Promise.all([
    selectRows<Row>("v_contact_lifecycle", { order: "contact_id.desc", limit: "500" }),
    selectRows<Row>("v_event_attendance_summary", { order: "starts_at.desc", limit: "40" }),
    selectRows<Row>("v_quality_metrics"),
    selectRows<Row>("v_brand_sponsorship_value", { order: "confirmed_sponsorship_value_eur.desc", limit: "20" }),
    selectRows<Row>("ticket_orders", { payment_status: "eq.completed", limit: "1000" }),
    selectRows<Row>("v_free_to_paid_segment", { limit: "1000" }),
    selectRows<Row>("v_winback_segment", { limit: "1000" }),
  ]);
  const totalContacts = contacts.rows.length;
  const attendance = events.rows.reduce((sum, row) => sum + numberValue(row.confirmed_attendees), 0);
  const sponsorValue = brands.rows.reduce((sum, row) => sum + numberValue(row.confirmed_sponsorship_value_eur), 0);
  const ticketRevenue = orders.rows.reduce((sum, row) => sum + numberValue(row.amount_eur), 0);
  const recent = [...events.rows].sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at))).slice(0, 6);
  const topBrands = brands.rows.slice(0, 5);
  const maxSponsor = Math.max(1, ...topBrands.map((row) => numberValue(row.confirmed_sponsorship_value_eur)));
  const error = contacts.error || events.error || quality.error || brands.error || orders.error || freeToPaid.error || winback.error;

  return <AppShell>
    <div className="hero-band"><div><p className="eyebrow"><span className="status-dot" /> VORTEX RUN CLUB · MADRID</p><h1>One community.<br />One source of truth.</h1><p>Member activity, event revenue and partner value in one place. Every person is fictional; every metric comes from the demo database.</p></div><div className="hero-side"><strong>26/27</strong><span>Season dashboard</span></div></div>
    <PageHeading eyebrow="CRM OVERVIEW" title="Community at a glance" description="A working view of the VORTEX community: who shows up, what events earn, which partners invest and who is ready for the next experience." />
    <DataState error={error} />
    <div className="stats-grid">
      <StatCard label="ACTIVE CONTACTS" value={totalContacts.toLocaleString("en-GB")} note="Members, prospects and partner contacts" />
      <StatCard label="CONFIRMED CHECK-INS" value={attendance.toLocaleString("en-GB")} note="Unique runner-event attendance" />
      <StatCard label="TICKET REVENUE" value={euro(ticketRevenue)} note={orders.rows.length + " completed fictional orders"} />
      <StatCard label="PARTNER INVESTMENT" value={euro(sponsorValue)} note="Confirmed + completed activations" />
    </div>
    <div className="quick-links"><a href="/runners">Explore runners →</a><a href="/events">Events & check-in →</a><a href="/brands">Partner portfolio →</a><a href="/segments">Live audiences →</a></div>
    <div className="two-column-grid">
      <Panel title="Recent and upcoming runs" action={<a className="text-link" href="/events">View calendar →</a>}>
        <div className="table-wrap"><table><thead><tr><th>Session</th><th>Date</th><th>Format</th><th>Checked in</th></tr></thead><tbody>
          {recent.map((event) => <tr key={String(event.event_id)}><td><strong>{safeText(event.name)}</strong><small>{safeText(event.location)}</small></td><td>{shortDate(event.starts_at)}</td><td><StatusTag>{safeText(event.event_type)}</StatusTag></td><td>{numberValue(event.confirmed_attendees)}</td></tr>)}
        </tbody></table></div>
      </Panel>
      <Panel title="Partner investment" action={<a className="text-link" href="/brands">Open partnerships →</a>}>
        <div className="bar-list">{topBrands.map((brand) => {
          const value = numberValue(brand.confirmed_sponsorship_value_eur);
          return <div className="bar-row" key={String(brand.brand_id)}><strong>{safeText(brand.brand_name)}</strong><div className="bar-track"><div className="bar-fill" style={{ width: Math.max(3, value / maxSponsor * 100) + "%" }} /></div><b>{euro(value)}</b></div>;
        })}</div>
        <p className="muted-copy">Partner cash and in-kind value are tracked independently from ticket sales.</p>
      </Panel>
    </div>
    <div className="two-column-grid">
      <Panel title="Audiences ready to activate" action={<a className="text-link" href="/segments">Review rules →</a>}>
        <div className="segment-card"><h3>Free-to-paid · {freeToPaid.rows.length} eligible</h3><p>Three or more free-run check-ins in 60 days, no completed paid order, and current email consent.</p></div>
        <div className="segment-card" style={{ marginTop: ".7rem" }}><h3>Win-back · {winback.rows.length} eligible</h3><p>Previously attended, absent for 45 days, with current marketing consent.</p></div>
      </Panel>
      <Panel title="Identity and data trust">
        <p className="panel-copy">Every runner receives a VORTEX CRM ID. Email and phone are matching clues only; QR scans connect to attendance without exposing email in the scan record.</p>
        <div className="rule-steps"><span>01 · Exact email match</span><span>02 · Phone match when email is absent</span><span>03 · Conflicting emails get flagged</span><span>04 · Name + city goes to human review</span></div>
      </Panel>
    </div>
    <div className="notice"><strong>Synthetic academic demo</strong><p>Names, contact details, ticket purchases and brand deals are invented for this project. The CRM is read-only and no real messages are sent.</p></div>
  </AppShell>;
}
