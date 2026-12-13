import { AppShell, DataState, PageHeading, Panel, StatusTag } from "../../components/app-shell";
import { numberValue, safeText, selectRows, shortDate } from "../../lib/supabase-rest";

type Runner = Record<string, unknown>;

export default async function RunnersPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
  const q = (rawQuery || "").trim().toLowerCase();
  const requestedPage = Number(rawPage || 1);
  const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
  const [result, consentResult] = await Promise.all([
    selectRows<Runner>("v_contact_lifecycle", { order: "contact_id.asc", limit: "1000" }),
    selectRows<Runner>("v_current_consent", { channel: "eq.email", purpose: "eq.marketing_email", limit: "1000" }),
  ]);
  const consentByContact = new Map(consentResult.rows.map((row) => [String(row.contact_id), row.status]));
  const filtered = result.rows.filter((runner) => !q || [runner.contact_id, runner.first_name, runner.last_name, runner.email, runner.city, runner.lifecycle_stage].some((value) => String(value ?? "").toLowerCase().includes(q)));
  const pageSize = 30;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const query = q ? `&q=${encodeURIComponent(q)}` : "";

  return <AppShell>
    <PageHeading eyebrow="B2C · CONTACTS" title="Runners" description="Search the unified contact table. Each person has a CRM-minted ID; source rows remain separate and traceable." />
    <DataState error={result.error || consentResult.error} />
    <Panel title={`${filtered.length.toLocaleString("en-GB")} active contacts`}>
      <form className="search-form" action="/runners"><input name="q" defaultValue={rawQuery || ""} placeholder="Search name, email, city or ID" aria-label="Search contacts" /><button type="submit">Search</button></form>
      {visible.length ? <div className="table-wrap"><table><thead><tr><th>CRM ID</th><th>Runner</th><th>City</th><th>Lifecycle</th><th>Email consent</th><th>Attendance</th><th>Paid spend</th><th>Last activity</th></tr></thead><tbody>
      {visible.map((runner) => <tr key={String(runner.contact_id)}><td><a className="text-link" href={`/runners/${runner.contact_id}`}>VX-{String(runner.contact_id).padStart(5, "0")}</a></td><td><strong>{safeText([runner.first_name, runner.last_name].filter(Boolean).join(" "), "Unknown contact")}</strong><small>{safeText(runner.email)}</small></td><td>{safeText(runner.city)}</td><td><StatusTag>{safeText(runner.lifecycle_stage)}</StatusTag></td><td><StatusTag>{safeText(consentByContact.get(String(runner.contact_id)), "not granted")}</StatusTag></td><td>{numberValue(runner.confirmed_attendances)}</td><td>{new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(numberValue(runner.net_ticket_spend_eur))}</td><td>{shortDate(runner.last_engagement_at)}</td></tr>)}
      </tbody></table></div> : !result.error && !consentResult.error ? <div className="empty-row">No contacts match this search.</div> : null}
      <div className="pagination"><span>Page {page} of {pageCount}</span><div>{page > 1 && <a className="button-secondary" href={`/runners?page=${page - 1}${query}`}>Previous</a>}{page < pageCount && <a className="button-secondary" href={`/runners?page=${page + 1}${query}`}>Next</a>}</div></div>
    </Panel>
  </AppShell>;
}
