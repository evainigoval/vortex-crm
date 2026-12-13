-- VORTEX CRM demo seed v1
-- Synthetic-only source data for the academic demo. Run once, after schema.sql.
-- This creates raw inputs and B2B reference data; identity resolution and
-- attendance confirmation are implemented in a later phase.

BEGIN;

-- This additive field is also included in schema.sql for fresh installs.
-- It lets the later resolver reproduce the course's name-and-city review rule.
ALTER TABLE public.community_registration ADD COLUMN IF NOT EXISTS raw_city TEXT;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.ingestion_run WHERE idempotency_key LIKE 'vortex-demo-seed-v1-%')
       OR EXISTS (SELECT 1 FROM public.community_registration)
       OR EXISTS (SELECT 1 FROM public.qr_scans)
       OR EXISTS (SELECT 1 FROM public.ticket_orders)
       OR EXISTS (SELECT 1 FROM public.event)
       OR EXISTS (SELECT 1 FROM public.brand) THEN
        RAISE EXCEPTION 'Demo seed stopped: source data already exists. Do not run this seed twice.';
    END IF;
END $$;

-- 40 fictional Friday/Sunday events across the 2026-27 project season.
INSERT INTO public.event (name, event_type, starts_at, location, published_at)
SELECT
    'VORTEX Demo Event ' || lpad(n::text, 2, '0'),
    CASE WHEN n % 5 = 0 THEN 'paid_event' ELSE 'free_run' END,
    (date '2026-09-04' + ((n - 1) / 2) * 7 + CASE WHEN n % 2 = 1 THEN 0 ELSE 2 END)::timestamp
        + CASE WHEN n % 2 = 1 THEN time '19:00' ELSE time '09:00' END,
    (ARRAY['Parque del Retiro, Madrid', 'Madrid Río, Madrid', 'Casa de Campo, Madrid', 'Parque del Oeste, Madrid'])[((n - 1) % 4) + 1],
    ((date '2026-08-28' + ((n - 1) / 2) * 7)::timestamp + time '12:00')
FROM generate_series(1, 40) AS g(n);

-- 12 fictional partner brands.
INSERT INTO public.brand (name)
SELECT 'VORTEX Demo Brand ' || lpad(n::text, 2, '0')
FROM generate_series(1, 12) AS g(n);

-- 18 fictional brand contacts; emails use the reserved example.test domain.
INSERT INTO public.contact (email, email_norm, first_name, last_name, city)
SELECT
    'brand.contact.' || lpad(n::text, 2, '0') || '@example.test',
    'brand.contact.' || lpad(n::text, 2, '0') || '@example.test',
    'Brand Contact',
    lpad(n::text, 2, '0'),
    'Madrid'
FROM generate_series(1, 18) AS g(n);

INSERT INTO public.brand_contact (brand_id, contact_id, role)
SELECT b.brand_id, c.contact_id,
       CASE WHEN c.email_norm LIKE '%01@%' THEN 'Partnership lead' ELSE 'Brand representative' END
FROM public.contact AS c
JOIN public.brand AS b
  ON b.name = 'VORTEX Demo Brand ' || lpad(((split_part(split_part(c.email_norm, '.', 3), '@', 1)::integer - 1) % 12 + 1)::text, 2, '0')
WHERE c.email_norm LIKE 'brand.contact.%@example.test';

-- 300 immutable website registration source rows.
-- Deliberate edge cases: repeated exact emails, formatting variations,
-- phone-only matches, same phone with different emails, and name/city review cases.
INSERT INTO public.community_registration
    (event_id, raw_name, raw_city, raw_age, raw_email, raw_phone, registered_at, opt_in_evidence)
SELECT
    e.event_id,
    (ARRAY['Lucia', 'Mateo', 'Sofia', 'Hugo', 'Paula', 'Leo', 'Claudia', 'Daniel', 'Valeria', 'Pablo', 'Ines', 'Mario'])[((p - 1) % 12) + 1]
        || ' ' || (ARRAY['Martin', 'Ruiz', 'Torres', 'Navarro', 'Serrano', 'Vega', 'Castro', 'Molina', 'Iglesias', 'Ortega', 'Prieto', 'Santos', 'Gil', 'Ramos', 'Leon'])[((p - 1) % 15) + 1]
        || ' ' || lpad(p::text, 3, '0'),
    (ARRAY['Madrid', 'Alcobendas', 'Getafe', 'Pozuelo de Alarcón'])[((p - 1) % 4) + 1],
    18 + ((p * 7) % 13),
    CASE
        WHEN n % 37 = 0 OR n % 17 = 0 THEN NULL
        WHEN n % 29 = 0 THEN 'alternate' || lpad((p % 80 + 1)::text, 3, '0') || '@example.test'
        WHEN n % 31 = 0 THEN ' Runner' || lpad(p::text, 3, '0') || '@Example.Test '
        ELSE 'runner' || lpad(p::text, 3, '0') || '@example.test'
    END,
    CASE
        WHEN n % 37 = 0 OR n % 11 = 0 THEN NULL
        ELSE '+34 000 000 ' || lpad((p % 180 + 1)::text, 3, '0')
    END,
    e.starts_at - ((n % 14) + 1) * interval '1 day',
    jsonb_build_object(
        'source', 'fictional website form',
        'marketing_email_opt_in', n % 4 <> 0,
        'synthetic', true
    )
FROM generate_series(1, 300) AS g(n)
CROSS JOIN LATERAL (SELECT CASE WHEN n % 37 = 0 THEN 1 ELSE ((n - 1) % 180) + 1 END AS p) AS person
JOIN public.event AS e
  ON e.name = 'VORTEX Demo Event ' || lpad((((n - 1) % 40) + 1)::text, 2, '0');

-- 500 immutable QR scans. The raw scan contains a synthetic token only,
-- never email or other direct contact details.
INSERT INTO public.qr_scans (qr_token, event_id, scanned_at)
SELECT
    'DEMO-QR-' || lpad((((n - 1) % 180) + 1)::text, 4, '0'),
    e.event_id,
    e.starts_at + interval '5 minutes' + ((n % 110) * interval '1 minute')
FROM generate_series(1, 500) AS g(n)
JOIN public.event AS e
  ON e.name = 'VORTEX Demo Event ' || lpad((((n - 1) % 40) + 1)::text, 2, '0');

-- 180 immutable ticket order source rows. Buyer identity stays separate from attendees.
INSERT INTO public.ticket_orders
    (event_id, buyer_name, buyer_email, amount_eur, payment_status, purchased_at)
SELECT
    e.event_id,
    (ARRAY['Lucía Martín', 'Mateo Ruiz', 'Sofía Torres', 'Hugo Navarro', 'Paula Serrano', 'Leo Vega'])[((p - 1) % 6) + 1],
    CASE WHEN n % 19 = 0 THEN NULL
         WHEN n % 23 = 0 THEN ' Buyer' || lpad(p::text, 3, '0') || '@Example.Test '
         ELSE 'runner' || lpad(p::text, 3, '0') || '@example.test'
    END,
    (ARRAY[10.00, 15.00, 20.00, 25.00])[(n % 4) + 1],
    CASE WHEN n % 20 = 0 THEN 'refunded'
         WHEN n % 13 = 0 THEN 'pending'
         WHEN n % 17 = 0 THEN 'cancelled'
         ELSE 'completed'
    END,
    e.starts_at - ((n % 21) + 1) * interval '1 day'
FROM generate_series(1, 180) AS g(n)
CROSS JOIN LATERAL (SELECT ((n - 1) % 180) + 1 AS p) AS person
JOIN public.event AS e
  ON e.name = 'VORTEX Demo Event ' || lpad(((((n - 1) % 8) + 1) * 5)::text, 2, '0');

-- 16 sponsorship records; confirmed/completed value is separate from ticket revenue.
INSERT INTO public.event_sponsorship (brand_id, event_id, sponsorship_value_eur, status)
SELECT
    b.brand_id,
    e.event_id,
    (ARRAY[250.00, 500.00, 750.00, 1000.00])[(n % 4) + 1],
    CASE WHEN n % 4 = 0 THEN 'proposed'
         WHEN n % 4 = 1 THEN 'confirmed'
         WHEN n % 4 = 2 THEN 'completed'
         ELSE 'cancelled'
    END
FROM generate_series(1, 16) AS g(n)
JOIN public.brand AS b
  ON b.name = 'VORTEX Demo Brand ' || lpad((((n - 1) % 12) + 1)::text, 2, '0')
JOIN public.event AS e
  ON e.name = 'VORTEX Demo Event ' || lpad(((((n - 1) % 8) + 1) * 5)::text, 2, '0');

-- Audit the source volumes. Identity pass counts remain pending until the resolver phase.
INSERT INTO public.ingestion_run (source_name, idempotency_key, rows_read, pass_counts, completed_at)
VALUES
    ('community_registration', 'vortex-demo-seed-v1-registrations', 300, '{"status":"seeded; resolution pending"}'::jsonb, now()),
    ('qr_scans', 'vortex-demo-seed-v1-qr-scans', 500, '{"status":"seeded; token binding pending"}'::jsonb, now()),
    ('ticket_orders', 'vortex-demo-seed-v1-ticket-orders', 180, '{"status":"seeded; resolution pending"}'::jsonb, now());

-- Keep identity sequences ahead of explicit imported IDs, including this CRM's B2B contacts.
SELECT setval(pg_get_serial_sequence('public.contact', 'contact_id'), COALESCE((SELECT max(contact_id) FROM public.contact), 1));

COMMIT;
