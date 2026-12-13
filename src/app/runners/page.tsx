import { AppShell, DataState, PageHeading, Panel, StatusTag } from "../../components/app-shell";
import { euro, numberValue, safeText, selectRows, shortDate } from "../../lib/supabase-rest";
type Row = Record<string, unknown>;

export default async function RunnersPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const value = (key: string) => Array.isArray(params[key]) ? params[key]![0] : params[key];
  const q = (value("q") || "").trim().toLowerCase();
  const stage = value("stage") || "";
  const ageBand = value("age") || "";
  const requestedPage = Number(value("page") || 1);
  const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
  const [contacts, lifecycle, consent, brandLinks] = await Promise.all([
    selectRows<Row>("contact", { select: "contact_id,first_name,last_name,email,email_norm,city,age,merged_into", merged_into: "is.null", order: "contact_id.asc", limit: "1000" }),
    selectRows<Row>("v_contact_lifecycle", { order: "contact_id.asc", limit: "1000" }),
    selectRows<Row>("v_current_consent", { channel: "eq.email", purpose: "eq.marketing_email", limit: "1000" }),
    selectRows<Row>("brand_contact", { select: "contact_id", limit: "1000" }),
  ]);
  const metricById = new Map(lifecycle.rows.map((row) => [String(row.contact_id), row]));
  const consentById = new Map(consent.rows.map((row) => [String(row.contact_id), row.status]));
  const partnerContactIds = new Set(brandLinks.rows.map((row) => String(row.contact_id)));
  const all = contacts.rows.filter((row) => !partnerContactIds.has(String(row.contact_id)) && !String(row.email_norm || row.email || "").startsWith("brand.contact.")).map((person) => ({ ...person, ...(metricById.get(String(person.contact_id)) || {}) }));
  const filtered = all.filter((runner) => {
    const textMatch = !q || [runner.contact_id, runner.first_name, runner.last_name, runner.email, runner.city, runner.lifecycle_stage].some((item) => String(item ?? "").toLowerCase().includes(q));
    const stageMatch = !stage || runner.lifecycle_stage === stage;
    const age = numberValue(runner.age);
    const ageMatch = !ageBand || (ageBand === "18-21" ? age >= 18 && age <= 21 : ageBand === "22-25" ? age >= 22 && age <= 25 : age >= 26 && age <= 30);
    return textMatch && stageMatch && ageMatch;
  });
  const pageSize = 25;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const query = [q ? "q=" + encodeURIComponent(q) : "", stage ? "stage=" + encodeURIComponent(stage) : "", ageBand ? "age=" + encodeURIComponent(ageBand) : ""].filter(Boolean).join("&");
  return <AppShell>
    <PageHeading eyebrow="B2C · RUNNER RELATIONSHIP MANAGEMENT" title="The people behind the miles." description="Search the fictional VORTEX runner base, explore each person's CRM timeline, and filter by lifecycle or age cohort. Runner profiles use invented example.test addresses." />
    <DataState error={contacts.error || lifecycle.error || consent.error || brandLinks.error} />
    <div className="stats-grid stats-grid-three"><section className="stat-card"><span className="stat-label">RUNNER PROFILES</span><strong>{all.length}</strong><span className="stat-note">Partner contacts excluded</span></section><section className="stat-card"><span className="stat-label">RETURNING COMMUNITY</span><strong>{all.filter((r) => numberValue(r.confirmed_attendances) >= 3).length}</strong><span className="stat-note">Three or more confirmed runs</span></section><section className="stat-card"><span className="stat-label">CONSENTED EMAILS</span><strong>{all.filter((r) => consentById.get(String(r.contact_id)) === "granted").length}</strong><span className="stat-note">Current marketing permission</span></section></div>
    <Panel title={filtered.length + " runner profiles"}><form className="search-form" action="/runners">
      <input name="q" defaultValue={value("q") || ""} placeholder="Search name, email, city or CRM ID" aria-label="Search runners" />
      <select name="stage" defaultValue={stage} aria-label="Filter by lifecycle"><option value="">All lifecycle stages</option><option value="prospect">Prospect</option><option value="engaged">Engaged</option><option value="customer">Customer</option><option value="repeat">Repeat</option><option value="lapsed">Lapsed</option></select>
      <select name="age" defaultValue={ageBand} aria-label="Filter by age"><option value="">All ages</option><option value="18-21">18–21</option><option value="22-25">22–25</option><option value="26-30">26–30</option></select>
      <button type="submit">Apply filters</button>
    </form>
    {visible.length ? <div className="table-wrap"><table><thead><tr><th>CRM ID</th><th>Runner</th><th>Age</th><th>City</th><th>Lifecycle</th><th>Email consent</th><th>Runs</th><th>Paid spend</th><th>Last seen</th></tr></thead><tbody>
      {visible.map((runner) => <tr key={String(runner.contact_id)}><td><a className="text-link" href={"/runners/" + runner.contact_id}>VX-{String(runner.contact_id).padStart(5, "0")}</a></td><td><strong>{safeText([runner.first_name, runner.last_name].filter(Boolean).join(" "), "Unknown runner")}</strong><small>{safeText(runner.email)}</small></td><td>{safeText(runner.age, "—")}</td><td>{safeText(runner.city)}</td><td><StatusTag>{safeText(runner.lifecycle_stage)}</StatusTag></td><td><StatusTag>{safeText(consentById.get(String(runner.contact_id)), "not granted")}</StatusTag></td><td>{numberValue(runner.confirmed_attendances)}</td><td>{euro(runner.net_ticket_spend_eur)}</td><td>{shortDate(runner.last_engagement_at)}</td></tr>)}
    </tbody></table></div> : <div className="empty-row">No runners match these filters.</div>}
    <div className="pagination"><span>Page {page} of {pageCount}</span><div>{page > 1 && <a className="button-secondary" href={"/runners?page=" + (page - 1) + (query ? "&" + query : "")}>Previous</a>}{page < pageCount && <a className="button-secondary" href={"/runners?page=" + (page + 1) + (query ? "&" + query : "")}>Next</a>}</div></div></Panel>
  </AppShell>;
}
