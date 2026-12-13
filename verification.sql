-- Read-only verification queries. Run after complete_pipeline.sql.

-- Required synthetic source volumes.
SELECT 'events' AS table_name, count(*) AS row_count FROM public.event
UNION ALL SELECT 'registrations', count(*) FROM public.community_registration
UNION ALL SELECT 'qr_scans', count(*) FROM public.qr_scans
UNION ALL SELECT 'ticket_orders', count(*) FROM public.ticket_orders
UNION ALL SELECT 'brands', count(*) FROM public.brand
UNION ALL SELECT 'brand_contacts', count(*) FROM public.brand_contact
UNION ALL SELECT 'sponsorships', count(*) FROM public.event_sponsorship
ORDER BY table_name;

-- Identity outcomes by pass (pass 4 is queued, not linked).
SELECT source_name, pass_counts
FROM public.ingestion_run
WHERE idempotency_key LIKE 'vortex-demo-seed-v1-%'
ORDER BY source_name;

-- Six data-quality metrics with numerator, denominator and ratio.
SELECT metric, numerator, denominator, percentage, definition
FROM public.v_quality_metrics
ORDER BY metric;

-- Audience/export parity: these are the same live views consumed by the CSV endpoints.
SELECT 'free_to_paid' AS segment, count(*) AS live_rows FROM public.v_free_to_paid_segment
UNION ALL
SELECT 'winback', count(*) FROM public.v_winback_segment;

-- Duplicate scan protection: this must return zero rows.
SELECT contact_id, event_id, count(*) AS attendance_rows
FROM public.attendance
GROUP BY contact_id, event_id
HAVING count(*) > 1;

-- Raw QR source privacy check: no email column exists by design; inspect permitted fields only.
SELECT scan_id, qr_token, event_id, scanned_at
FROM public.qr_scans
ORDER BY scan_id
LIMIT 5;
