-- Refresh the fictional VORTEX demo data after schema, seed and pipeline setup.
-- Historical registrations and ticket orders are immutable and intentionally untouched.
BEGIN;

ALTER TABLE public.contact ADD COLUMN IF NOT EXISTS age SMALLINT;

UPDATE public.contact
SET first_name = (ARRAY['Lucia','Mateo','Sofia','Hugo','Paula','Leo','Claudia','Daniel','Valeria','Pablo','Ines','Mario'])[(contact_id % 12) + 1],
    last_name = (ARRAY['Martin','Ruiz','Torres','Navarro','Serrano','Vega','Castro','Molina','Iglesias','Ortega'])[(contact_id % 10) + 1],
    age = 18 + mod(contact_id * 7, 13)
WHERE merged_into IS NULL AND email_norm NOT LIKE 'brand.contact.%';

UPDATE public.contact
SET first_name = (ARRAY['Elena','Javier','Aitana','Bruno','Nora','Adrian','Marta','Diego'])[(contact_id % 8) + 1],
    last_name = (ARRAY['Vega','Santos','Ruiz','Gil','Cano','Lopez','Ramos'])[(contact_id % 7) + 1],
    age = 25 + mod(contact_id, 8)
WHERE email_norm LIKE 'brand.contact.%';

UPDATE public.brand
SET name = (ARRAY['Nike','Powerade','Be Levels','Innocent','Strava','New Balance','OxyRun','Running Findes','The Social Hub','Superchulo','TUMBAO','Maurten'])[brand_id]
WHERE brand_id BETWEEN 1 AND 12;

UPDATE public.event
SET starts_at = (DATE '2026-08-07' + (((event_id - 1)::integer / 2) * 7) + CASE WHEN mod(event_id, 2) = 1 THEN 0 ELSE 2 END)::timestamp
                 + CASE WHEN mod(event_id, 2) = 1 THEN TIME '19:00' ELSE TIME '09:00' END,
    published_at = ((DATE '2026-08-07' + (((event_id - 1)::integer / 2) * 7) + CASE WHEN mod(event_id, 2) = 1 THEN 0 ELSE 2 END - 10)::timestamp + TIME '12:00'),
    location = (ARRAY['Parque del Retiro, Madrid','Madrid Rio, Madrid','Casa de Campo, Madrid','Parque del Oeste, Madrid'])[((event_id - 1) % 4) + 1],
    name = CASE
      WHEN mod(event_id, 10) = 0 THEN 'VORTEX x Nike Track Night'
      WHEN mod(event_id, 5) = 0 THEN 'Powerade Tempo Lab'
      WHEN mod(event_id, 2) = 1 THEN 'Friday Club Run #' || lpad(event_id::text, 2, '0')
      ELSE 'Sunday Long Run #' || lpad(event_id::text, 2, '0')
    END
WHERE event_id BETWEEN 1 AND 40;

-- Source attendance ends at event 30; the remaining ten sessions are upcoming.
UPDATE public.event
SET starts_at = (DATE '2026-12-18' + (((event_id - 31)::integer / 2) * 7) + CASE WHEN mod(event_id, 2) = 1 THEN 0 ELSE 2 END)::timestamp
                 + CASE WHEN mod(event_id, 2) = 1 THEN TIME '19:00' ELSE TIME '09:00' END,
    published_at = ((DATE '2026-12-18' + (((event_id - 31)::integer / 2) * 7) + CASE WHEN mod(event_id, 2) = 1 THEN 0 ELSE 2 END - 10)::timestamp + TIME '12:00')
WHERE event_id BETWEEN 31 AND 40;

UPDATE public.event_sponsorship
SET sponsorship_value_eur = CASE sponsorship_id
      WHEN 1 THEN 2500 WHEN 2 THEN 1000 WHEN 3 THEN 800 WHEN 4 THEN 500
      WHEN 5 THEN 1600 WHEN 6 THEN 900 WHEN 7 THEN 600 WHEN 8 THEN 400
      WHEN 9 THEN 1000 WHEN 10 THEN 700 WHEN 11 THEN 400 WHEN 12 THEN 250
      WHEN 13 THEN 900 WHEN 14 THEN 600 WHEN 15 THEN 350 ELSE 200 END,
    status = CASE sponsorship_id
      WHEN 1 THEN 'completed' WHEN 2 THEN 'confirmed' WHEN 3 THEN 'proposed' WHEN 4 THEN 'completed'
      WHEN 5 THEN 'confirmed' WHEN 6 THEN 'completed' WHEN 7 THEN 'proposed' WHEN 8 THEN 'confirmed'
      WHEN 9 THEN 'completed' WHEN 10 THEN 'confirmed' WHEN 11 THEN 'proposed' WHEN 12 THEN 'cancelled'
      WHEN 13 THEN 'confirmed' WHEN 14 THEN 'completed' WHEN 15 THEN 'proposed' ELSE 'cancelled' END
WHERE sponsorship_id BETWEEN 1 AND 16;

COMMIT;

SELECT count(*) AS runner_profiles, min(age) AS youngest, max(age) AS oldest
FROM public.contact WHERE merged_into IS NULL AND email_norm NOT LIKE 'brand.contact.%';

SELECT b.name, sum(s.sponsorship_value_eur) FILTER (WHERE s.status IN ('confirmed','completed')) AS earned_or_confirmed_eur
FROM public.brand b JOIN public.event_sponsorship s USING (brand_id)
GROUP BY b.name ORDER BY earned_or_confirmed_eur DESC NULLS LAST;

SELECT event_type, count(*) FROM public.event GROUP BY event_type ORDER BY event_type;
