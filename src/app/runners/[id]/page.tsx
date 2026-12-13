import { notFound } from "next/navigation";
import { AppShell, DataState, PageHeading, Panel, StatusTag } from "../../../components/app-shell";
import { euro, safeText, selectRows, shortDate } from "../../../lib/supabase-rest";

type Row = Record<string, unknown>;

export default async function RunnerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [contact, lifecycle, links, interactions, consent] = await Promise.all([
    selectRows<Row>("contact", { contact_id: `eq.${id}`, merged_into: "is.null", limit: "1" }),
    selectRows<Row>("v_contact_lifecycle", { contact_id: `eq.${id}`, limit: "1" }),
    selectRows<Row>("contact_source_link", { contact_id: `eq.${id}`, order: "resolved_at.desc", limit: "100" }),
    selectRows<Row>("interaction", { contact_id: `eq.${id}`, order: "occurred_at.desc", limit: "100" }),
    selectRows<Row>("v_current_consent", { contact_id: `eq.${id}`, channel: "eq.email", purpose: "eq.marketing_email", limit: "1" }),
  ]);
  if (!contact.error && contact.rows.length === 0) notFound();
  const person = contact.rows[0] || {};
  const metrics = lifecycle.rows[0] || {};

  return <AppShell>
    <a className="back-link" href="/runners">Back to all runners</a>
    <PageHeading eyebrow={`CRM ID | VX-${String(id).padStart(5, "0")}`} title={[person.first_name, person.last_name].filter(Boolean).join(" ") || "Contact details"} description="A single person view with derived engagement, timeline activity and auditable source links." />
    <DataState error={contact.error || lifecycle.error || links.error || interactions.error || consent.error} />
    <div className="stats-grid stats-grid-three"><section className="stat-card"><span className="stat-label">LIFECYCLE</span><strong><StatusTag>{safeText(metrics.lifecycle_stage)}</StatusTag></strong></section><section className="stat-card"><span className="stat-label">CONFIRMED ATTENDANCE</span><strong>{safeText(metrics.confirmed_attendances, "0")}</strong></section><section className="stat-card"><span className="stat-label">COMPLETED PAID ORDERS</span><strong>{safeText(metrics.completed_paid_purchases, "0")}</strong></section></div>
    <div className="two-column-grid">
      <Panel title="Contact profile"><dl className="detail-grid"><dt>Email</dt><dd>{safeText(person.email)}</dd><dt>Age</dt><dd>{safeText(person.age, "—")}</dd><dt>Phone</dt><dd>{safeText(person.phone)}</dd><dt>City</dt><dd>{safeText(person.city)}</dd><dt>CRM ID</dt><dd>VX-{String(id).padStart(5, "0")}</dd><dt>Marketing email consent</dt><dd><StatusTag>{safeText(consent.rows[0]?.status, "not granted")}</StatusTag></dd><dt>Net ticket spend</dt><dd>{euro(metrics.net_ticket_spend_eur)}</dd></dl></Panel>
      <Panel title="Sources resolved into this contact">
        {links.rows.length ? <div className="source-list">{links.rows.map((row) => <div className="source-item" key={String(row.link_id)}><strong>{safeText(row.source_name)}</strong><span>Row {safeText(row.source_row_id)} · {safeText(row.match_method)}</span><small>{safeText(row.confidence)} confidence{row.review_flag ? " · flagged" : ""}</small></div>)}</div> : <p className="muted-copy">No resolved source links.</p>}
      </Panel>
    </div>
    <Panel title="Interaction timeline">
      {interactions.rows.length ? <div className="timeline">{interactions.rows.map((row) => <article className="timeline-item" key={String(row.interaction_id)}><span className="timeline-dot" /><div><div className="timeline-title"><strong>{safeText(row.interaction_type)}</strong><span>{shortDate(row.occurred_at)}</span></div><p>{safeText(row.notes, safeText(row.channel))}{row.amount_eur != null ? ` · ${euro(row.amount_eur)}` : ""}</p>{row.source_link_id != null && <small>Source link #{safeText(row.source_link_id)}</small>}</div></article>)}</div> : <p className="muted-copy">No interactions resolved yet.</p>}
    </Panel>
  </AppShell>;
}

