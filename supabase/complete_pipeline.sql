-- VORTEX CRM pipeline, metrics and live audiences.
-- Run after schema.sql and demo_seed.sql. Safe to re-run: source rows already
-- linked or queued are skipped, attendance/interactions are unique, and views
-- are replaced from current source data.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE UNIQUE INDEX IF NOT EXISTS contact_active_email_unique_idx
    ON public.contact (email_norm)
    WHERE email_norm IS NOT NULL AND merged_into IS NULL;

CREATE OR REPLACE FUNCTION public.crm_normalize_email(value TEXT)
RETURNS TEXT LANGUAGE SQL IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE
        WHEN value IS NULL OR btrim(value) = '' THEN NULL
        WHEN lower(btrim(value)) ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
            THEN lower(btrim(value))
        ELSE NULL
    END
$$;

CREATE OR REPLACE FUNCTION public.crm_normalize_phone(value TEXT)
RETURNS TEXT LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE AS $$
DECLARE digits TEXT; raw_value TEXT;
BEGIN
    IF value IS NULL OR btrim(value) = '' THEN RETURN NULL; END IF;
    raw_value := btrim(value);
    digits := regexp_replace(raw_value, '[^0-9]', '', 'g');
    IF left(digits, 2) = '00' THEN digits := substr(digits, 3); END IF;
    IF left(raw_value, 1) = '+' THEN
        IF length(digits) BETWEEN 8 AND 15 THEN RETURN '+' || digits; END IF;
        RETURN NULL;
    END IF;
    IF length(digits) = 9 THEN digits := '34' || digits; END IF;
    IF length(digits) BETWEEN 8 AND 15 THEN RETURN '+' || digits; END IF;
    RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION public.crm_normalize_name(value TEXT)
RETURNS TEXT LANGUAGE SQL IMMUTABLE PARALLEL SAFE AS $$
    SELECT NULLIF(translate(lower(regexp_replace(btrim(value), '\s+', ' ', 'g')),
        'áéíóúüñàèìòù', 'aeiouunaeiou'), '')
$$;

CREATE OR REPLACE FUNCTION public.resolve_demo_sources()
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE
    source_row RECORD;
    resolved_contact_id BIGINT;
    email_value TEXT;
    phone_value TEXT;
    name_value TEXT;
    city_value TEXT;
    clean_name TEXT;
    match_value TEXT;
    confidence_value TEXT;
    flagged BOOLEAN;
    candidate_id BIGINT;
    source_count INTEGER := 0;
    review_count INTEGER := 0;
BEGIN
    -- Passes 1 to 5 for community registrations, in source order.
    FOR source_row IN
        SELECT r.* FROM public.community_registration AS r
        WHERE NOT EXISTS (SELECT 1 FROM public.contact_source_link l WHERE l.registration_id = r.registration_id)
          AND NOT EXISTS (SELECT 1 FROM public.review_queue q WHERE q.registration_id = r.registration_id)
        ORDER BY r.registration_id
    LOOP
        resolved_contact_id := NULL;
        candidate_id := NULL;
        flagged := false;
        email_value := public.crm_normalize_email(source_row.raw_email);
        phone_value := public.crm_normalize_phone(source_row.raw_phone);
        name_value := public.crm_normalize_name(source_row.raw_name);
        city_value := public.crm_normalize_name(source_row.raw_city);
        clean_name := regexp_replace(btrim(coalesce(source_row.raw_name, '')), '\s+', ' ', 'g');

        -- Pass 1: exact normalized email.
        IF email_value IS NOT NULL THEN
            SELECT c.contact_id INTO resolved_contact_id
            FROM public.contact c
            WHERE c.merged_into IS NULL AND c.email_norm = email_value
            ORDER BY c.contact_id LIMIT 1;
            IF resolved_contact_id IS NOT NULL THEN
                match_value := 'pass_1_email_exact'; confidence_value := 'high';
            END IF;
        END IF;

        -- Pass 2: exact phone only when this source has no usable email.
        IF resolved_contact_id IS NULL AND email_value IS NULL AND phone_value IS NOT NULL THEN
            SELECT c.contact_id INTO resolved_contact_id
            FROM public.contact c
            WHERE c.merged_into IS NULL AND c.phone_norm = phone_value
            ORDER BY c.contact_id LIMIT 1;
            IF resolved_contact_id IS NOT NULL THEN
                match_value := 'pass_2_phone_exact_no_email'; confidence_value := 'high';
            END IF;
        END IF;

        -- Pass 3: same phone and a different email; link to the same person and flag it.
        IF resolved_contact_id IS NULL AND email_value IS NOT NULL AND phone_value IS NOT NULL THEN
            SELECT c.contact_id INTO resolved_contact_id
            FROM public.contact c
            WHERE c.merged_into IS NULL AND c.phone_norm = phone_value
              AND c.email_norm IS NOT NULL AND c.email_norm <> email_value
            ORDER BY c.contact_id LIMIT 1;
            IF resolved_contact_id IS NOT NULL THEN
                match_value := 'pass_3_same_phone_different_emails'; confidence_value := 'medium'; flagged := true;
            END IF;
        END IF;

        -- Pass 4: same normalized name and city, with no email or phone in common; queue, never merge.
        IF resolved_contact_id IS NULL AND name_value IS NOT NULL AND city_value IS NOT NULL THEN
            SELECT c.contact_id INTO candidate_id
            FROM public.contact c
            WHERE c.merged_into IS NULL
              AND public.crm_normalize_name(concat_ws(' ', c.first_name, c.last_name)) = name_value
              AND public.crm_normalize_name(c.city) = city_value
              AND (email_value IS NULL OR c.email_norm IS DISTINCT FROM email_value)
              AND (phone_value IS NULL OR c.phone_norm IS DISTINCT FROM phone_value)
            ORDER BY c.contact_id LIMIT 1;
            IF candidate_id IS NOT NULL THEN
                INSERT INTO public.review_queue (registration_id, candidate_contact_id, reason)
                VALUES (source_row.registration_id, candidate_id,
                    'Pass 4: same normalized name and city; no email or phone in common. Manual review required.');
                review_count := review_count + 1;
                CONTINUE;
            END IF;
        END IF;

        -- Pass 5: mint a CRM identifier for an unmatched source row.
        IF resolved_contact_id IS NULL THEN
            INSERT INTO public.contact (email, email_norm, phone, phone_norm, first_name, last_name, city, age)
            VALUES (
                NULLIF(btrim(source_row.raw_email), ''), email_value,
                NULLIF(btrim(source_row.raw_phone), ''), phone_value,
                NULLIF(split_part(clean_name, ' ', 1), ''),
                NULLIF(substr(clean_name, length(split_part(clean_name, ' ', 1)) + 2), ''),
                NULLIF(btrim(source_row.raw_city), ''), source_row.raw_age
            ) RETURNING contact_id INTO resolved_contact_id;
            match_value := 'pass_5_new_contact'; confidence_value := 'low';
        ELSE
            -- Fill only missing golden-record attributes; never rewrite source values.
            UPDATE public.contact
            SET phone = COALESCE(phone, NULLIF(btrim(source_row.raw_phone), '')),
                phone_norm = COALESCE(phone_norm, phone_value),
                city = COALESCE(city, NULLIF(btrim(source_row.raw_city), ''))
            WHERE contact_id = resolved_contact_id;
        END IF;

        UPDATE public.contact
        SET age = source_row.raw_age
        WHERE contact_id = resolved_contact_id AND age IS NULL AND source_row.raw_age IS NOT NULL;

        INSERT INTO public.contact_source_link
            (contact_id, registration_id, match_method, confidence, review_flag)
        VALUES (resolved_contact_id, source_row.registration_id, match_value, confidence_value, flagged);
        source_count := source_count + 1;
    END LOOP;

    -- Ticket buyers have email but no phone/city in this source. Purchases never imply consent.
    FOR source_row IN
        SELECT o.* FROM public.ticket_orders o
        WHERE NOT EXISTS (SELECT 1 FROM public.contact_source_link l WHERE l.order_id = o.order_id)
          AND NOT EXISTS (SELECT 1 FROM public.review_queue q WHERE q.order_id = o.order_id)
        ORDER BY o.order_id
    LOOP
        email_value := public.crm_normalize_email(source_row.buyer_email);
        resolved_contact_id := NULL;
        IF email_value IS NOT NULL THEN
            SELECT c.contact_id INTO resolved_contact_id
            FROM public.contact c
            WHERE c.merged_into IS NULL AND c.email_norm = email_value
            ORDER BY c.contact_id LIMIT 1;
        END IF;
        IF resolved_contact_id IS NOT NULL THEN
            match_value := 'pass_1_email_exact'; confidence_value := 'high';
        ELSE
            clean_name := regexp_replace(btrim(coalesce(source_row.buyer_name, '')), '\s+', ' ', 'g');
            INSERT INTO public.contact (email, email_norm, first_name, last_name)
            VALUES (NULLIF(btrim(source_row.buyer_email), ''), email_value,
                NULLIF(split_part(clean_name, ' ', 1), ''),
                NULLIF(substr(clean_name, length(split_part(clean_name, ' ', 1)) + 2), ''))
            RETURNING contact_id INTO resolved_contact_id;
            match_value := 'pass_5_new_contact'; confidence_value := 'low';
        END IF;
        INSERT INTO public.contact_source_link
            (contact_id, order_id, match_method, confidence)
        VALUES (resolved_contact_id, source_row.order_id, match_value, confidence_value);
        source_count := source_count + 1;
    END LOOP;

    -- Consent is sourced only from the registration's explicit form evidence.
    INSERT INTO public.consent_history (contact_id, channel, purpose, status, source, evidence, recorded_at)
    SELECT l.contact_id, 'email', 'marketing_email',
           CASE WHEN (r.opt_in_evidence->>'marketing_email_opt_in')::boolean THEN 'granted' ELSE 'denied' END,
           'website_registration',
           r.opt_in_evidence || jsonb_build_object('registration_id', r.registration_id, 'synthetic', true),
           r.registered_at
    FROM public.community_registration r
    JOIN public.contact_source_link l ON l.registration_id = r.registration_id
    WHERE NOT EXISTS (
        SELECT 1 FROM public.consent_history c
        WHERE c.contact_id = l.contact_id AND c.purpose = 'marketing_email'
          AND c.evidence->>'registration_id' = r.registration_id::text
    );

    -- QR scans have no email. Bind their synthetic token to a CRM contact via the issued credential.
    INSERT INTO public.qr_credential (contact_id, token_hash)
    SELECT DISTINCT ON (s.qr_token)
        l.contact_id,
        encode(extensions.digest(convert_to(s.qr_token, 'UTF8'), 'sha256'), 'hex')
    FROM public.qr_scans s
    JOIN public.community_registration r ON right(r.raw_name, 3) = right(s.qr_token, 3)
    JOIN public.contact_source_link l ON l.registration_id = r.registration_id
    WHERE NOT EXISTS (
        SELECT 1 FROM public.qr_credential q
        WHERE q.token_hash = encode(extensions.digest(convert_to(s.qr_token, 'UTF8'), 'sha256'), 'hex')
    )
    ORDER BY s.qr_token, r.registration_id
    ON CONFLICT (token_hash) DO NOTHING;

    INSERT INTO public.contact_source_link (contact_id, scan_id, match_method, confidence)
    SELECT DISTINCT q.contact_id, s.scan_id, 'qr_token_binding', 'high'
    FROM public.qr_scans s
    JOIN public.qr_credential q
      ON q.token_hash = encode(extensions.digest(convert_to(s.qr_token, 'UTF8'), 'sha256'), 'hex')
     AND q.revoked_at IS NULL
    WHERE NOT EXISTS (SELECT 1 FROM public.contact_source_link l WHERE l.scan_id = s.scan_id)
    ON CONFLICT (scan_id) DO NOTHING;

    -- Confirm the first valid scan per contact/event only; repeat scans remain in the raw source.
    INSERT INTO public.attendance (contact_id, event_id, scan_id, confirmed_at)
    SELECT ranked.contact_id, ranked.event_id, ranked.scan_id, ranked.scanned_at
    FROM (
        SELECT l.contact_id, s.event_id, s.scan_id, s.scanned_at,
               row_number() OVER (PARTITION BY l.contact_id, s.event_id ORDER BY s.scanned_at, s.scan_id) AS row_num
        FROM public.qr_scans s
        JOIN public.contact_source_link l ON l.scan_id = s.scan_id
        JOIN public.qr_credential q
          ON q.token_hash = encode(extensions.digest(convert_to(s.qr_token, 'UTF8'), 'sha256'), 'hex')
         AND q.contact_id = l.contact_id AND q.revoked_at IS NULL
        WHERE s.scanned_at <= now()
    ) AS ranked
    WHERE ranked.row_num = 1
    ON CONFLICT (contact_id, event_id) DO NOTHING;

    INSERT INTO public.interaction (contact_id, source_link_id, occurred_at, interaction_type, channel, notes)
    SELECT l.contact_id, l.link_id, r.registered_at, 'registration', 'website', 'Synthetic run signup'
    FROM public.contact_source_link l JOIN public.community_registration r USING (registration_id)
    WHERE NOT EXISTS (SELECT 1 FROM public.interaction i WHERE i.source_link_id = l.link_id AND i.interaction_type = 'registration')
    ON CONFLICT DO NOTHING;

    INSERT INTO public.interaction (contact_id, source_link_id, occurred_at, interaction_type, amount_eur, channel, notes)
    SELECT l.contact_id, l.link_id, o.purchased_at, 'purchase',
           CASE WHEN o.payment_status = 'completed' THEN o.amount_eur ELSE NULL END,
           'website', 'Synthetic ticket order; status=' || o.payment_status
    FROM public.contact_source_link l JOIN public.ticket_orders o USING (order_id)
    WHERE NOT EXISTS (SELECT 1 FROM public.interaction i WHERE i.source_link_id = l.link_id AND i.interaction_type = 'purchase')
    ON CONFLICT DO NOTHING;

    INSERT INTO public.interaction (contact_id, source_link_id, occurred_at, interaction_type, channel, notes)
    SELECT a.contact_id, l.link_id, a.confirmed_at, 'attendance', 'QR check-in', 'First valid scan for this contact/event'
    FROM public.attendance a
    JOIN public.contact_source_link l ON l.scan_id = a.scan_id
    WHERE NOT EXISTS (SELECT 1 FROM public.interaction i WHERE i.source_link_id = l.link_id AND i.interaction_type = 'attendance')
    ON CONFLICT DO NOTHING;

    -- Persist per-pass totals on the original seed runs; a rerun reproduces the same counts.
    UPDATE public.ingestion_run
    SET pass_counts = jsonb_build_object(
        'pass_1_email_exact', (SELECT count(*) FROM public.contact_source_link WHERE registration_id IS NOT NULL AND match_method = 'pass_1_email_exact'),
        'pass_2_phone_exact_no_email', (SELECT count(*) FROM public.contact_source_link WHERE registration_id IS NOT NULL AND match_method = 'pass_2_phone_exact_no_email'),
        'pass_3_same_phone_different_emails', (SELECT count(*) FROM public.contact_source_link WHERE registration_id IS NOT NULL AND match_method = 'pass_3_same_phone_different_emails'),
        'pass_4_review', (SELECT count(*) FROM public.review_queue WHERE registration_id IS NOT NULL),
        'pass_5_new_contact', (SELECT count(*) FROM public.contact_source_link WHERE registration_id IS NOT NULL AND match_method = 'pass_5_new_contact')
    )
    WHERE idempotency_key = 'vortex-demo-seed-v1-registrations';

    UPDATE public.ingestion_run
    SET pass_counts = jsonb_build_object(
        'pass_1_email_exact', (SELECT count(*) FROM public.contact_source_link WHERE order_id IS NOT NULL AND match_method = 'pass_1_email_exact'),
        'pass_5_new_contact', (SELECT count(*) FROM public.contact_source_link WHERE order_id IS NOT NULL AND match_method = 'pass_5_new_contact')
    )
    WHERE idempotency_key = 'vortex-demo-seed-v1-ticket-orders';

    UPDATE public.ingestion_run
    SET pass_counts = jsonb_build_object(
        'qr_token_binding', (SELECT count(*) FROM public.contact_source_link WHERE scan_id IS NOT NULL AND match_method = 'qr_token_binding'),
        'attendance_confirmed', (SELECT count(*) FROM public.attendance),
        'duplicate_or_invalid_scans_not_confirmed', (SELECT count(*) FROM public.qr_scans) - (SELECT count(*) FROM public.attendance)
    )
    WHERE idempotency_key = 'vortex-demo-seed-v1-qr-scans';

    RETURN jsonb_build_object(
        'registration_links', (SELECT count(*) FROM public.contact_source_link WHERE registration_id IS NOT NULL),
        'ticket_order_links', (SELECT count(*) FROM public.contact_source_link WHERE order_id IS NOT NULL),
        'qr_scan_links', (SELECT count(*) FROM public.contact_source_link WHERE scan_id IS NOT NULL),
        'review_queue', (SELECT count(*) FROM public.review_queue WHERE status = 'open'),
        'attendance', (SELECT count(*) FROM public.attendance)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_demo_sources() FROM PUBLIC, anon, authenticated;

-- Derived contact profile, computed from resolved source activity.
DROP VIEW IF EXISTS public.v_free_to_paid_segment;
DROP VIEW IF EXISTS public.v_winback_segment;
DROP VIEW IF EXISTS public.v_contact_lifecycle;
CREATE VIEW public.v_contact_lifecycle WITH (security_invoker = true) AS
WITH attendance_metrics AS (
    SELECT a.contact_id,
           count(*)::integer AS confirmed_attendances,
           count(*) FILTER (WHERE a.confirmed_at >= now() - interval '30 days')::integer AS attendances_30d,
           count(*) FILTER (WHERE a.confirmed_at >= now() - interval '60 days')::integer AS attendances_60d,
           min(a.confirmed_at) AS first_attendance_at, max(a.confirmed_at) AS last_attendance_at
    FROM public.attendance a GROUP BY a.contact_id
), purchase_metrics AS (
    SELECT l.contact_id,
           count(*) FILTER (WHERE o.payment_status = 'completed' AND o.purchased_at <= now())::integer AS completed_paid_purchases,
           coalesce(sum(o.amount_eur) FILTER (WHERE o.payment_status = 'completed' AND o.purchased_at <= now()), 0)::numeric(10,2) AS net_ticket_spend_eur,
           max(o.purchased_at) FILTER (WHERE o.payment_status = 'completed' AND o.purchased_at <= now()) AS last_purchase_at
    FROM public.contact_source_link l JOIN public.ticket_orders o ON o.order_id = l.order_id
    WHERE l.order_id IS NOT NULL GROUP BY l.contact_id
), interaction_metrics AS (
    SELECT contact_id, min(occurred_at) AS first_interaction_at, max(occurred_at) AS last_interaction_at
    FROM public.interaction GROUP BY contact_id
), base AS (
    SELECT c.contact_id, c.email, c.email_norm, c.phone, c.phone_norm,
           c.first_name, c.last_name, c.city, c.merged_into,
           coalesce(a.confirmed_attendances,0) AS confirmed_attendances,
           coalesce(a.attendances_30d,0) AS attendances_30d,
           coalesce(a.attendances_60d,0) AS attendances_60d,
           a.first_attendance_at, a.last_attendance_at,
           coalesce(p.completed_paid_purchases,0) AS completed_paid_purchases,
           coalesce(p.net_ticket_spend_eur,0)::numeric(10,2) AS net_ticket_spend_eur,
           p.last_purchase_at, i.first_interaction_at, i.last_interaction_at,
           CASE WHEN a.last_attendance_at IS NULL AND p.last_purchase_at IS NULL THEN NULL
                ELSE greatest(a.last_attendance_at, p.last_purchase_at) END AS last_engagement_at
    FROM public.contact c
    LEFT JOIN attendance_metrics a USING (contact_id)
    LEFT JOIN purchase_metrics p USING (contact_id)
    LEFT JOIN interaction_metrics i USING (contact_id)
    WHERE c.merged_into IS NULL
)
SELECT base.*,
       CASE WHEN last_engagement_at < now() - interval '90 days' THEN 'lapsed'
            WHEN completed_paid_purchases >= 2 THEN 'repeat'
            WHEN completed_paid_purchases = 1 THEN 'customer'
            WHEN confirmed_attendances > 0 THEN 'engaged'
            ELSE 'prospect' END AS lifecycle_stage
FROM base;

CREATE OR REPLACE VIEW public.v_current_consent WITH (security_invoker = true) AS
SELECT DISTINCT ON (contact_id, channel, purpose)
       contact_id, channel, purpose, status, source, recorded_at
FROM public.consent_history
ORDER BY contact_id, channel, purpose, recorded_at DESC, consent_id DESC;

CREATE OR REPLACE VIEW public.v_marketable_contacts WITH (security_invoker = true) AS
SELECT c.contact_id, c.email, c.email_norm, c.first_name, c.last_name, c.city
FROM public.contact c
JOIN public.v_current_consent s ON s.contact_id = c.contact_id
 AND s.channel = 'email' AND s.purpose = 'marketing_email' AND s.status = 'granted'
WHERE c.merged_into IS NULL AND c.email_norm IS NOT NULL AND btrim(c.email_norm) <> '';

CREATE OR REPLACE VIEW public.v_free_to_paid_segment WITH (security_invoker = true) AS
SELECT m.contact_id, m.email, m.first_name, m.last_name, m.city,
       (mod(m.contact_id, 10) = 0) AS is_control_group,
       count(DISTINCT a.event_id)::integer AS free_run_attendances_60d
FROM public.v_marketable_contacts m
JOIN public.attendance a ON a.contact_id = m.contact_id AND a.confirmed_at >= now() - interval '60 days'
JOIN public.event e ON e.event_id = a.event_id AND e.event_type = 'free_run'
JOIN public.v_contact_lifecycle l ON l.contact_id = m.contact_id
WHERE l.completed_paid_purchases = 0
GROUP BY m.contact_id, m.email, m.first_name, m.last_name, m.city
HAVING count(DISTINCT a.event_id) >= 3;

CREATE OR REPLACE VIEW public.v_winback_segment WITH (security_invoker = true) AS
SELECT m.contact_id, m.email, m.first_name, m.last_name, m.city,
       l.last_attendance_at, l.confirmed_attendances
FROM public.v_marketable_contacts m
JOIN public.v_contact_lifecycle l ON l.contact_id = m.contact_id
WHERE l.confirmed_attendances >= 1
  AND NOT EXISTS (SELECT 1 FROM public.attendance a
                  WHERE a.contact_id = m.contact_id AND a.confirmed_at >= now() - interval '45 days');

CREATE OR REPLACE VIEW public.v_event_attendance_summary WITH (security_invoker = true) AS
SELECT e.event_id, e.name, e.event_type, e.starts_at, e.location,
       count(DISTINCT a.contact_id)::integer AS confirmed_attendees
FROM public.event e LEFT JOIN public.attendance a USING (event_id)
GROUP BY e.event_id, e.name, e.event_type, e.starts_at, e.location;

CREATE OR REPLACE VIEW public.v_quality_metrics WITH (security_invoker = true) AS
WITH active AS (SELECT * FROM public.contact WHERE merged_into IS NULL),
sources AS (
    SELECT (SELECT count(*) FROM public.community_registration)
         + (SELECT count(*) FROM public.qr_scans)
         + (SELECT count(*) FROM public.ticket_orders) AS total_rows,
    (SELECT count(*) FROM public.contact_source_link) AS linked_rows
),
metrics AS (
    SELECT 'Usable email'::text AS metric,
           count(*) FILTER (WHERE email_norm IS NOT NULL AND email_norm ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')::bigint AS numerator,
           count(*)::bigint AS denominator,
           'Active contacts with a syntactically usable normalized email / all active contacts.'::text AS definition
    FROM active
    UNION ALL
    SELECT 'Current marketing consent',
           count(DISTINCT c.contact_id) FILTER (WHERE s.status = 'granted')::bigint,
           (SELECT count(*) FROM active)::bigint,
           'Active contacts with latest affirmative marketing_email consent / all active contacts.'
    FROM active c LEFT JOIN public.v_current_consent s ON s.contact_id = c.contact_id AND s.channel='email' AND s.purpose='marketing_email'
    UNION ALL
    SELECT 'Merged duplicate contacts',
           count(*) FILTER (WHERE merged_into IS NOT NULL)::bigint,
           count(*)::bigint,
           'Losing contact IDs retained with merged_into / all CRM-minted contacts.'
    FROM public.contact
    UNION ALL
    SELECT 'Source rows unresolved',
           greatest(total_rows - linked_rows, 0)::bigint,
           total_rows::bigint,
           'Raw source rows without a contact_source_link; open review rows remain unresolved.'
    FROM sources
    UNION ALL
    SELECT 'No interaction in 24 months',
           count(*) FILTER (WHERE i.last_interaction_at IS NULL OR i.last_interaction_at < now() - interval '24 months')::bigint,
           count(*)::bigint,
           'Active contacts with no interaction in the last 24 months / all active contacts.'
    FROM active c LEFT JOIN (SELECT contact_id, max(occurred_at) AS last_interaction_at FROM public.interaction GROUP BY contact_id) i USING (contact_id)
    UNION ALL
    SELECT 'Unreachable on any marketing channel',
           count(*) FILTER (WHERE NOT (
               (c.email_norm IS NOT NULL AND ce.status = 'granted') OR
               (c.phone_norm IS NOT NULL AND cs.status = 'granted')
           ))::bigint,
           count(*)::bigint,
           'Active contacts with no usable channel and current purpose-specific consent / all active contacts.'
    FROM active c
    LEFT JOIN public.v_current_consent ce ON ce.contact_id=c.contact_id AND ce.channel='email' AND ce.purpose='marketing_email'
    LEFT JOIN public.v_current_consent cs ON cs.contact_id=c.contact_id AND cs.channel='sms' AND cs.purpose='marketing_sms'
)
SELECT metric, numerator, denominator,
       CASE WHEN denominator = 0 THEN 0::numeric ELSE round(100.0 * numerator / denominator, 1) END AS percentage,
       definition
FROM metrics;

INSERT INTO public.segment_definition (name, definition)
VALUES
  ('Free-to-paid runners', '{"view":"v_free_to_paid_segment","rule":"At least 3 confirmed free-run attendances in 60 days and zero completed paid purchases","suppression":"Current marketing_email consent required","journey":{"trigger":"Third qualifying free-run attendance","control_percent":10,"measurement_days":30}}'::jsonb),
  ('Win-back runners', '{"view":"v_winback_segment","rule":"At least 1 historical confirmed attendance and none in 45 days","suppression":"Current marketing_email consent required"}'::jsonb)
ON CONFLICT (name) DO UPDATE SET definition=EXCLUDED.definition, updated_at=now();

GRANT SELECT ON public.v_contact_lifecycle, public.v_current_consent, public.v_marketable_contacts,
    public.v_free_to_paid_segment, public.v_winback_segment, public.v_event_attendance_summary,
    public.v_quality_metrics TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.v_contact_lifecycle, public.v_current_consent,
    public.v_marketable_contacts, public.v_free_to_paid_segment, public.v_winback_segment,
    public.v_event_attendance_summary, public.v_quality_metrics FROM anon, authenticated;

COMMIT;

-- Run once after this file to resolve current synthetic source rows. It is idempotent.
SELECT public.resolve_demo_sources();
