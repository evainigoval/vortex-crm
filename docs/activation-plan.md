# VORTEX CRM - Activation Plan

No campaign is sent by the demo. These are live, consent-suppressed audiences and a measurable journey design.

## Segment 1 - Free-to-paid runners

- **Entry rule:** at least three confirmed free-run attendances in the previous 60 days and zero completed paid purchases.
- **Channel suppression:** current granted marketing_email consent and a usable normalized email are mandatory at query and export time.
- **Journey trigger:** the third qualifying free-run attendance.
- **Exclusions:** merged contacts, unresolved source rows, no current email consent, unusable email, any completed paid order, or an active/cooldown journey record.
- **Control:** deterministic 10% assignment from CRM contact_id, so the same person stays in the same group.
- **Measurement:** compare first completed paid purchase within 30 days for eligible contacts in treatment and control. Report eligible population, purchases and conversion rate.
- **Offer policy:** no discount is sent automatically; the marketer may propose a relevant paid experience.

## Segment 2 - Win-back runners

- **Entry rule:** at least one historical confirmed attendance and no confirmed attendance in the previous 45 days.
- **Channel suppression:** current granted marketing_email consent and a usable normalized email are mandatory at query and export time.
- **Exclusions:** merged contacts, no activity history, no usable email, or no current purpose-specific consent.
- **Measurement:** compare return attendance within 30 days for any future treatment and holdout. Do not send from this public demo.

## Guardrails

Definitions live in segment_definition as JSON. Membership is recalculated from database views when viewed or exported. CSV exports contain only contact_id, email and first/last name; consent is enforced in the source view and cannot be switched off in the interface.