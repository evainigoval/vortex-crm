import { AppShell, PageHeading, Panel } from "../../components/app-shell";

const rules = [
  ["01", "Exact normalized email", "Automatic link · high confidence. Trim and lowercase; do not strip Gmail dots or plus tags."],
  ["02", "Exact normalized phone when email is absent", "Automatic link · high confidence. Normalize unambiguous Spanish numbers to E.164."],
  ["03", "Same phone, different emails", "Link to the same contact and flag for review · medium confidence. Preserve both raw source values."],
  ["04", "Same normalized name and city only", "Add to the review queue · low confidence. Never merge from a name alone."],
  ["05", "No match", "Mint a new immutable CRM contact ID and record the unmatched source row."],
];

export default function MethodologyPage() {
  return <AppShell>
    <PageHeading eyebrow="METHOD · IDENTITY RESOLUTION" title="A match is a decision, not a guess." description="The rule follows the course guide in order. Every linked raw source row records its method, confidence, timestamp and CRM-owned contact ID." />
    <Panel title="Five matching passes"><div className="method-list">{rules.map(([number, title, copy]) => <article className="method-row" key={number}><span>{number}</span><div><h3>{title}</h3><p>{copy}</p></div></article>)}</div></Panel>
    <div className="two-column-grid">
      <Panel title="Source boundaries"><ul className="plain-list"><li>Website registration keeps the submitted name, city, email, phone and opt-in evidence.</li><li>QR scan source keeps token, event and timestamp only; it has no email.</li><li>Ticket orders identify the buyer. A buyer and ticket attendee may differ.</li><li>Source rows are append-only. Corrections are recorded as new evidence.</li></ul></Panel>
      <Panel title="Lifecycle and consent"><ul className="plain-list"><li>Prospect: registered, with no confirmed attendance or completed paid purchase.</li><li>Engaged: one or more confirmed attendances, with no completed paid purchase.</li><li>Customer: one completed paid purchase. Repeat: two or more.</li><li>Lapsed takes precedence when the last engagement was over 90 days ago.</li><li>Purchase and attendance are not marketing consent. Current purpose-specific consent is required for every audience and export.</li></ul></Panel>
    </div>
    <Panel title="Merge safety"><p className="panel-copy">The CRM mints an immutable contact ID. If contacts are ever merged, the losing ID remains in the table through the merged_into field and the merge audit; active screens exclude merged IDs and resolve references through the survivor.</p></Panel>
  </AppShell>;
}
