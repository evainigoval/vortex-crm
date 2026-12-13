# VORTEX CRM · Run Club Intelligence

**Repository:** https://github.com/evainigoval/vortex-crm
**Vercel project URL:** https://vortex-crm-wine.vercel.app/

VORTEX is a fictional Madrid run club. Runners register for free Friday and Sunday workouts with an email, receive a personal QR, and check in at the meeting point. Paid experiences and fictional brand sponsors add the second and B2B data sources. Without a CRM, the club cannot reliably recognise returning runners, measure the move from free runs to paid events, or contact people who have not consented.

## What this CRM does

- Mints an immutable contact_id for each person. Email, phone and QR are matching attributes, never the primary key.
- Keeps registration, QR scan and ticket order source rows separate and traceable through contact_source_link.
- Applies the five identity passes below. A same-name-and-city case is queued for review and never merged automatically.
- Computes lifecycle, attendance, paid purchase value, sponsorship value and six data-quality ratios from source rows.
- Provides live, consent-suppressed Free-to-paid and Win-back audiences, plus minimal CSV exports.
- Uses the Supabase anon key only for server-rendered, read-only queries. No service-role key or browser write access.

## Identity rule

1. Exact normalized email → automatic link.
2. If email is absent, exact normalized phone → automatic link.
3. Same normalized phone with different emails → link and flag.
4. Same normalized name and city, with no email or phone in common → manual review; do not merge.
5. No match → create a new CRM contact and count it.

QR check-in is a separate deterministic credential binding. A raw QR scan contains no email. Repeated scans are preserved, but attendance is unique per contact and event.

## Data model

contact (1) → (many) interaction, consent_history, and contact_source_link. Each source row links to at most one contact; raw registrations, scans and orders do not reference the contact directly. event connects registrations, scans, attendance, ticket orders and sponsorships. brand_contact connects a CRM person to a fictional brand; sponsor value remains separate from ticket revenue. See [docs/data-model.md](docs/data-model.md).

~~~~mermaid
erDiagram
    CONTACT ||--o{ CONTACT_SOURCE_LINK : resolves
    CONTACT ||--o{ INTERACTION : has
    CONTACT ||--o{ CONSENT_HISTORY : has
    EVENT ||--o{ COMMUNITY_REGISTRATION : receives
    EVENT ||--o{ QR_SCANS : receives
    CONTACT ||--o{ ATTENDANCE : has
    EVENT ||--o{ ATTENDANCE : confirms
    TICKET_ORDERS ||--o{ TICKET_ITEMS : contains
    BRAND ||--o{ BRAND_CONTACT : includes
    BRAND ||--o{ EVENT_SPONSORSHIP : funds
    EVENT ||--o{ EVENT_SPONSORSHIP : receives
~~~~

## Synthetic data

data/ contains deterministic CSV exports and ground_truth.json. Counts: 40 events, 300 registrations, 500 QR scans, 180 orders, 12 fictional brands, 18 brand contacts and 16 sponsorships. All email addresses use example.test; phone fixtures are deliberately non-routable. No real contacts, brands or partnerships are used.

## Screens

Overview · Runners and runner detail · Events and QR attendance · Brand partnerships · Segments and export · Data quality · Methodology.

## Setup and deployment

1. Create a Supabase project and run supabase/schema.sql.
2. Run supabase/demo_seed.sql once. It stops if source data is already present.
3. Run supabase/complete_pipeline.sql to resolve sources and create live metrics/segment views. It is designed to be idempotent.
4. Set SUPABASE_URL and SUPABASE_ANON_KEY in Vercel → Project Settings → Environment Variables, then redeploy. These values allow read-only access under RLS. Never add a service-role key.
5. Vercel redeploys after a commit to the connected public GitHub repository.

Local commands: npm install, npm run dev, npm test, npm run data:generate, npm run build.

## Data quality

The live panel shows usable email, current marketing consent, merged duplicates, unresolved source rows, contacts without an interaction in 24 months, and contacts unreachable on any consented marketing channel. Each metric includes its numerator, denominator and definition. supabase/verification.sql contains the SQL behind the panel.

## Activation plan

Free-to-paid: third qualifying free-run attendance starts eligibility; at least three confirmed free runs in 60 days and zero completed paid orders; current email consent required; deterministic 10% control; first paid purchase measured within 30 days. Win-back: prior attendance and none in 45 days, also consent-suppressed. No real messages are sent. Details: [docs/activation-plan.md](docs/activation-plan.md).

## Academic hand-in

- One-page model: docs/data-model.md.
- AI use log: docs/ai-log-template.md (complete with your own experience).
- Three-minute walkthrough: docs/video-script.md.
- Public read-only demo: connect this repository to Vercel and add the two environment variables above.
