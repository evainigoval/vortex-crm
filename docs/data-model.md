VORTEX CRM — One-page data model
Business problem
VORTEX is a fictional Madrid run club that publishes free Friday and Sunday workouts. Runners register on the website with an email address and receive a personal QR code. At the workout, a founder scans the QR to record attendance. Paid event orders and sponsor relationships add purchase and B2B data. Without one CRM, VORTEX cannot reliably recognise returning runners, measure conversion from free workouts to paid events, or know who may be contacted for marketing. A CRM-minted contact ID, traceable source links and explicit consent rules provide one dependable view of each person.
Entities and relationships
- contact: one person, whether prospect, runner, customer or brand contact. contact_id is minted by VORTEX and never changes. Email and phone are matching attributes, not primary keys. Merged contacts retain their ID through merged_into and a merge audit.
- event: one published workout or paid event, with date, location and event type.
- community_registration: immutable website signup for one event. Keeps the submitted email and opt-in evidence as received.
- qr_credentials: a personal QR credential linked to one contact. Store a token hash and revocation time.
- qr_scans: immutable scan record containing token, event and scan time; it contains no email. A valid token resolves through qr_credentials to the registered contact.
- attendance: one confirmed contact-event attendance, created from a valid scan. Enforce uniqueness on (contact_id, event_id) so repeat scans do not count twice.
- ticket_orders: immutable purchase source with buyer details, event, amount, payment status and time. ticket_items links each ticket to its attendee, who may differ from the buyer.
- contact_source_link: records the contact resolved from each raw source row, the method, confidence and timestamp. A source row links to at most one contact; unresolved cases remain in review_queue.
- interaction and consent_history: provide the contact timeline and timestamped channel- and purpose-specific permissions. Marketing audiences require current affirmative consent and a reachable channel.
- brand, brand_contact and event_sponsorship: connect sponsor organisations, their people and sponsored events. Sponsorship value is separate from ticket revenue.
- segment_definition: stores live segment rules, not frozen member lists.
```mermaid
erDiagram
    CONTACT ||--o{ COMMUNITY_REGISTRATION : registers
    EVENT ||--o{ COMMUNITY_REGISTRATION : receives
    CONTACT ||--o{ QR_CREDENTIAL : owns
    QR_CREDENTIAL ||--o{ QR_SCANS : resolves
    EVENT ||--o{ QR_SCANS : receives
    CONTACT ||--o{ ATTENDANCE : has
    EVENT ||--o{ ATTENDANCE : records
    EVENT ||--o{ TICKET_ORDERS : sells
    TICKET_ORDERS ||--o{ TICKET_ITEMS : contains
    CONTACT ||--o{ TICKET_ITEMS : attends_as
    CONTACT ||--o{ CONTACT_SOURCE_LINK : resolved_by
    CONTACT ||--o{ INTERACTION : has
    CONTACT ||--o{ CONSENT_HISTORY : has
    BRAND ||--o{ BRAND_CONTACT : includes
    CONTACT ||--o{ BRAND_CONTACT : represents
    BRAND ||--o{ EVENT_SPONSORSHIP : funds
    EVENT ||--o{ EVENT_SPONSORSHIP : receives
```
Identity rule
For source rows that need person matching, follow the course guide in order: (1) exact normalized email → merge automatically; (2) when email is absent, exact normalized phone → merge automatically; (3) same normalized phone with different emails → merge and flag; (4) same normalized name and city, with no email or phone in common → send to review, do not merge; (5) no match → create a separate contact and count it. A QR scan is attached through the CRM-issued credential; this deterministic check-in link does not replace or reorder the five matching passes.
Derived rules
Lifecycle is calculated from activity: prospect (registered, no confirmed attendance or completed purchase), engaged (attendance, no completed purchase), customer (one completed purchase), repeat (two or more completed purchases), or lapsed (no activity for 90 days after engagement). Apply precedence lapsed > repeat > customer > engaged > prospect. Initial live segments: consented free-to-paid runners (at least three free-run attendances in 60 days, no completed paid purchase) and win-back runners (historical attendance, none in 45 days). The free-to-paid journey starts at the third qualifying attendance, assigns a deterministic 10% control group, and measures first paid purchase within 30 days. No real messages are sent.
