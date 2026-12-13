# VORTEX CRM · Data model

## Business and decision

VORTEX is a fictional Madrid run club that posts free Friday and Sunday workouts. Runners register with an email, receive a personal QR, and are checked in at the meeting point. Paid experiences and fictional brand sponsors add new purchase and B2B sources. Without a single view, VORTEX cannot identify repeat runners, measure free-to-paid conversion, or safely activate consented audiences.

The CRM, not a source system, mints an immutable contact_id. Email, phone and QR are identifiers used to resolve source rows; they are never person primary keys. Raw inputs stay unchanged and every automatic decision is recorded in contact_source_link. Uncertain name-and-city matches wait in review_queue.

## Entities and cardinality

| Entity | One row means | Key relationships |
|---|---|---|
| contact | One runner, prospect or brand representative | One contact has many source links, interactions and consent decisions. |
| event | One published workout or paid experience | One event receives many registrations, scans, attendances, orders and sponsorships. |
| community_registration | One immutable web signup | Stores raw name, city, email, phone, timestamp and opt-in evidence. |
| qr_credential | One issued personal QR credential | Stores a token hash and contact; active token is unique per contact. |
| qr_scans | One raw scan with token, event and time | Contains no email. Resolve only through an active credential. |
| attendance | One confirmed contact-event attendance | Unique on contact_id + event_id; repeat scans remain in qr_scans. |
| ticket_orders / ticket_items | One purchase by a buyer / one ticket attendee | Buyer may differ from attendee; refunds do not count as completed value. |
| contact_source_link | One source row resolved to at most one contact | Stores method, confidence, flag and resolution time. |
| interaction | One dated action | Belongs to one contact and can reference its source link. |
| consent_history | One purpose- and channel-specific decision | Latest decision governs; attendance and purchase are not consent. |
| brand / brand_contact / event_sponsorship | One fictional company / its CRM person / one event partnership | Sponsorship value is separate from ticket revenue. |
| review_queue / contact_merge_audit | One unresolved candidate / one merge or reversal event | Pass 4 never auto-merges; losing IDs remain traceable. |
| segment_definition | One live audience rule as JSON | Save the rule, re-run it for current membership and count. |

~~~~mermaid
erDiagram
    CONTACT ||--o{ CONTACT_SOURCE_LINK : resolves
    CONTACT ||--o{ INTERACTION : has
    CONTACT ||--o{ CONSENT_HISTORY : records
    EVENT ||--o{ COMMUNITY_REGISTRATION : receives
    EVENT ||--o{ QR_SCANS : receives
    QR_CREDENTIAL ||--o{ QR_SCANS : validates
    CONTACT ||--o{ ATTENDANCE : attends
    EVENT ||--o{ ATTENDANCE : hosts
    EVENT ||--o{ TICKET_ORDERS : sells
    TICKET_ORDERS ||--o{ TICKET_ITEMS : contains
    CONTACT ||--o{ BRAND_CONTACT : represents
    BRAND ||--o{ BRAND_CONTACT : employs
    BRAND ||--o{ EVENT_SPONSORSHIP : funds
    EVENT ||--o{ EVENT_SPONSORSHIP : receives
~~~~

## Identity rule

1. Exact normalized email: automatic match, high confidence.
2. If email is absent, exact normalized phone: automatic match, high confidence.
3. Same normalized phone with different emails: link to the same contact and flag, medium confidence.
4. Same normalized name and city with no email or phone in common: queue for human review; do not merge.
5. No match: create a new contact and count it.

Normalize email by trimming and lowercasing; do not strip Gmail dots or plus tags. Normalize a clearly Spanish phone to E.164. Normalize names by trimming, collapsing whitespace, lowercasing and removing accents for comparison only. Preserve submitted values in source tables. QR-token binding is a check-in credential decision and is separate from the five identity passes.

Expected pass counts and the exact synthetic source IDs for each injected case are generated in data/ground_truth.json. After the resolver runs, the measured counts are persisted in ingestion_run; report those live counts rather than treating expected fixture counts as measured results.

## Lifecycle, consent and derived metrics

Prospect means registered with no confirmed attendance or completed paid order. Engaged means at least one confirmed attendance and no completed paid order. Customer means one completed paid order; repeat means two or more. Lapsed means the latest attendance or completed purchase was more than 90 days ago; lapsed takes precedence over the other stages. Future-dated activity is excluded from current lifecycle totals.

Marketing audiences require the latest affirmative decision for the exact purpose and channel, plus a usable contact channel. A withdrawal suppresses the person immediately. Derived views calculate attendance in 30/60 days, purchases, net ticket spend, recent interaction, sponsorship value and quality ratios.

## Synthetic source volumes

40 events · 300 registrations · 500 QR scans · 180 ticket orders · 12 fictional brands · 18 brand contacts · 16 sponsorships. The reproducible files and injected-case counts are in data/ground_truth.json.
