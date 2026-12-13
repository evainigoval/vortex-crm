import { AppShell, DataState, PageHeading, Panel, StatCard, StatusTag } from "../components/app-shell";
import { euro, numberValue, safeText, selectRows, shortDate } from "../lib/supabase-rest";

type ContactMetric = Record<string, unknown>;
type EventMetric = Record<string, unknown>;
type QualityMetric = Record<string, unknown>;
type BrandMetric = Record<string, unknown>;

export default async function OverviewPage() {
  const [contacts, events, quality, brands] = await Promise.all([
    selectRows<ContactMetric>("v_contact_lifecycle", { order: "contact_id.desc", limit: "500" }),
    selectRows<EventMetric>("v_event_attendance_summary", { order: "starts_at.desc", limit: "40" }),
    selectRows<QualityMetric>("v_quality_metrics"),
    selectRows<BrandMetric>("v_brand_sponsorship_value"),
  ]);
  const totalContacts = contacts.rows.length;
  const attendance = events.rows.reduce((sum, row) => sum + numberValue(row.confirmed_attendees), 0);
  const sponsorValue = brands.rows.reduce((sum, row) => sum + numberValue(row.confirmed_sponsorship_value_eur), 0);
  const consent = quality.rows.find((row) => row.metric === "Current marketing consent");
  const upcoming = events.rows.slice(0, 5);
  const error = contacts.error || events.error || quality.error || brands.error;

  return <AppShell>
    <PageHeading eyebrow="VORTEX · MADRID" title="One community. One source of truth." description="A read-only CRM for a fictional run club. Registrations, QR attendance and paid experiences resolve to one CRM-minted runner ID." />
    <DataState error={error} />
    <div className="stats-grid">
      <StatCard label="ACTIVE CONTACTS" value={totalContacts.toLocaleString("en-GB")} note="Runners, prospects and brand contacts" />
      <StatCard label="CONFIRMED ATTENDANCES" value={attendance.toLocaleString("en-GB")} note="One person counted once per event" />
      <StatCard label="CURRENT EMAIL CONSENT" value={`${numberValue(consent?.numerator).toLocaleString("en-GB")} / ${numberValue(consent?.denominator).toLocaleString("en-GB")}`} note="Latest purpose-specific decision" />
      <StatCard label="SPONSORSHIP VALUE" value={euro(sponsorValue)} note="Confirmed and completed only" />
    </div>
    <div className="two-column-grid">
      <Panel title="Recent events" action={<a className="text-link" href="/events">All events →</a>}>
        {upcoming.length ? <div className="table-wrap"><table><thead><tr><th>Event</th><th>Date</th><th>Type</th><th>Attended</th></tr></thead><tbody>
          {upcoming.map((event) => <tr key={String(event.event_id)}><td><strong>{safeText(event.name)}</strong><small>{safeText(event.location)}</small></td><td>{shortDate(event.starts_at)}</td><td><StatusTag>{safeText(event.event_type)}</StatusTag></td><td>{numberValue(event.confirmed_attendees)}</td></tr>)}
        </tbody></table></div> : <DataState error={null} empty />}
      </Panel>
      <Panel title="The identity decision" action={<a className="text-link" href="/methodology">Read the rule →</a>}>
        <p className="panel-copy">Email and phone help identify a person; neither is the primary key. VORTEX mints an immutable <code>contact_id</code> and records every source match for review.</p>
        <div className="rule-steps"><span>01 · Exact email</span><span>02 · Phone when email is absent</span><span>03 · Shared phone, different email: flag</span><span>04 · Name + city: review, never merge</span><span>05 · No match: create a contact</span></div>
      </Panel>
    </div>
    <Panel title="Project status"><div className="notice"><strong>Academic demo · synthetic data only</strong><p>All source rows are fictional. The public application is read-only and marketing audiences require current affirmative consent.</p></div></Panel>
  </AppShell>;
}
