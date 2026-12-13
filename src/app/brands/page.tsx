import { AppShell, DataState, PageHeading, Panel, StatusTag } from "../../components/app-shell";
import { euro, numberValue, safeText, selectRows } from "../../lib/supabase-rest";
type Row = Record<string, unknown>;

export default async function BrandsPage() {
  const [brands, brandContacts, contacts, sponsorships, events] = await Promise.all([
    selectRows<Row>("v_brand_sponsorship_value", { order: "confirmed_sponsorship_value_eur.desc", limit: "100" }),
    selectRows<Row>("brand_contact", { select: "brand_id,contact_id,role", limit: "100" }),
    selectRows<Row>("contact", { select: "contact_id,first_name,last_name,email", merged_into: "is.null", limit: "1000" }),
    selectRows<Row>("event_sponsorship", { select: "sponsorship_id,brand_id,event_id,sponsorship_value_eur,status", order: "recorded_at.desc", limit: "100" }),
    selectRows<Row>("event", { select: "event_id,name,starts_at", limit: "100" }),
  ]);
  const contactById = new Map(contacts.rows.map((row) => [String(row.contact_id), row]));
  const eventById = new Map(events.rows.map((row) => [String(row.event_id), row]));
  const total = brands.rows.reduce((sum, row) => sum + numberValue(row.confirmed_sponsorship_value_eur), 0);
  const committed = sponsorships.rows.filter((row) => ["confirmed","completed"].includes(String(row.status))).reduce((sum, row) => sum + numberValue(row.sponsorship_value_eur), 0);
  const max = Math.max(1, ...brands.rows.map((row) => numberValue(row.confirmed_sponsorship_value_eur)));
  const error = brands.error || brandContacts.error || contacts.error || sponsorships.error || events.error;
  return <AppShell>
    <PageHeading eyebrow="B2B · PARTNERSHIP INTELLIGENCE" title="The brands backing the miles." description="Track event investment, activations and partner relationships separately from runner ticket revenue. Every brand and deal below is fictional." />
    <DataState error={error} />
    <div className="stats-grid stats-grid-three"><section className="stat-card"><span className="stat-label">PARTNER BRANDS</span><strong>{brands.rows.length}</strong><span className="stat-note">Fictional portfolio accounts</span></section><section className="stat-card"><span className="stat-label">BRAND CONTACTS</span><strong>{brandContacts.rows.length}</strong><span className="stat-note">Named relationship owners</span></section><section className="stat-card"><span className="stat-label">COMMITTED PARTNER VALUE</span><strong>{euro(committed)}</strong><span className="stat-note">Confirmed and completed deals</span></section></div>
    <div className="two-column-grid">
      <Panel title="Partner portfolio">
        <div className="bar-list">{brands.rows.slice(0,8).map((brand) => {
          const value = numberValue(brand.confirmed_sponsorship_value_eur);
          const count = brandContacts.rows.filter((row) => String(row.brand_id) === String(brand.brand_id)).length;
          return <div key={String(brand.brand_id)}><div className="bar-row"><strong>{safeText(brand.brand_name)}</strong><div className="bar-track"><div className="bar-fill" style={{ width: Math.max(3, value / max * 100) + "%" }} /></div><b>{euro(value)}</b></div><small className="muted-copy">{count} CRM contact{count === 1 ? "" : "s"}</small></div>;
        })}</div>
      </Panel>
      <Panel title="Brand relationship map"><div className="table-wrap"><table><thead><tr><th>Partner</th><th>Contact</th><th>Role</th></tr></thead><tbody>
        {brandContacts.rows.map((item) => { const person = contactById.get(String(item.contact_id)) || {}; const brand = brands.rows.find((row) => String(row.brand_id) === String(item.brand_id)); return <tr key={String(item.contact_id)}><td><strong>{safeText(brand?.brand_name)}</strong></td><td>{safeText([person.first_name,person.last_name].filter(Boolean).join(" "))}<small>{safeText(person.email)}</small></td><td>{safeText(item.role)}</td></tr>; })}
      </tbody></table></div></Panel>
    </div>
    <Panel title="Activation pipeline"><div className="table-wrap"><table><thead><tr><th>Partner</th><th>Activation</th><th>Event date</th><th>Investment</th><th>Status</th></tr></thead><tbody>
      {sponsorships.rows.map((row) => { const brand = brands.rows.find((item) => String(item.brand_id) === String(row.brand_id)); const event = eventById.get(String(row.event_id)) || {}; return <tr key={String(row.sponsorship_id)}><td><strong>{safeText(brand?.brand_name)}</strong></td><td>{safeText(event.name)}</td><td>{event.starts_at ? new Intl.DateTimeFormat("en-GB",{dateStyle:"medium"}).format(new Date(String(event.starts_at))) : "—"}</td><td>{euro(row.sponsorship_value_eur)}</td><td><StatusTag>{safeText(row.status)}</StatusTag></td></tr>; })}
    </tbody></table></div></Panel>
    <div className="notice"><strong>Revenue is separated by source</strong><p>Ticket orders belong to the runner-side event funnel. Sponsorships belong to the B2B partner portfolio. The overview keeps both visible without adding them into one misleading sales total.</p></div>
  </AppShell>;
}
