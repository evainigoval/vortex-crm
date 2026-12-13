import { AppShell, DataState, PageHeading, Panel } from "../../components/app-shell";
import { euro, numberValue, safeText, selectRows } from "../../lib/supabase-rest";
type Row = Record<string, unknown>;

export default async function BrandsPage() {
  const [brands, contacts, sponsorships] = await Promise.all([
    selectRows<Row>("v_brand_sponsorship_value", { order: "confirmed_sponsorship_value_eur.desc", limit: "100" }),
    selectRows<Row>("brand_contact", { select: "brand_id,contact_id,role", limit: "100" }),
    selectRows<Row>("event_sponsorship", { select: "sponsorship_id,brand_id,event_id,sponsorship_value_eur,status", order: "recorded_at.desc", limit: "100" }),
  ]);
  const contactCount = (brandId: unknown) => contacts.rows.filter((row) => String(row.brand_id) === String(brandId)).length;
  const total = brands.rows.reduce((sum, row) => sum + numberValue(row.confirmed_sponsorship_value_eur), 0);
  return <AppShell>
    <PageHeading eyebrow="B2B · PARTNERSHIPS" title="Brands and event value" description="Fictional sponsor organisations and their people share the CRM contact model. Sponsorship revenue is reported separately from ticket sales." />
    <DataState error={brands.error || contacts.error || sponsorships.error} />
    <div className="stats-grid stats-grid-three"><section className="stat-card"><span className="stat-label">FICTIONAL BRANDS</span><strong>{brands.rows.length}</strong></section><section className="stat-card"><span className="stat-label">BRAND CONTACTS</span><strong>{contacts.rows.length}</strong></section><section className="stat-card"><span className="stat-label">CONFIRMED SPONSORSHIP VALUE</span><strong>{euro(total)}</strong></section></div>
    <Panel title="Partner portfolio"><div className="table-wrap"><table><thead><tr><th>Brand</th><th>CRM contacts</th><th>Confirmed value</th></tr></thead><tbody>
      {brands.rows.map((row) => <tr key={String(row.brand_id)}><td><strong>{safeText(row.brand_name)}</strong></td><td>{contactCount(row.brand_id)}</td><td>{euro(row.confirmed_sponsorship_value_eur)}</td></tr>)}
    </tbody></table></div></Panel>
    <Panel title="Sponsorship records"><div className="table-wrap"><table><thead><tr><th>Record</th><th>Brand ID</th><th>Event ID</th><th>Value</th><th>Status</th></tr></thead><tbody>
      {sponsorships.rows.map((row) => <tr key={String(row.sponsorship_id)}><td>#{safeText(row.sponsorship_id)}</td><td>{safeText(row.brand_id)}</td><td>{safeText(row.event_id)}</td><td>{euro(row.sponsorship_value_eur)}</td><td>{safeText(row.status)}</td></tr>)}
    </tbody></table></div></Panel>
  </AppShell>;
}
