-- One-time presentation refresh for the fictional VORTEX academic demo.
-- Safe to run after schema.sql, demo_seed.sql and complete_pipeline.sql.
BEGIN;

ALTER TABLE public.contact ADD COLUMN IF NOT EXISTS age SMALLINT;
ALTER TABLE public.community_registration ADD COLUMN IF NOT EXISTS raw_age SMALLINT;
UPDATE public.community_registration SET raw_age = 18 + mod(registration_id * 7, 13) WHERE raw_age IS NULL;

UPDATE public.contact c
SET first_name = names.first_name,
    last_name = names.last_name,
    age = 18 + mod((regexp_match(c.email_norm, '^runner([0-9]+)@example\.test$'))[1]::INTEGER * 7, 13)
FROM (
  SELECT * FROM (VALUES
    (1,'Lucía','Martín'),(2,'Mateo','Ruiz'),(3,'Sofía','Torres'),(4,'Hugo','Navarro'),
    (5,'Paula','Serrano'),(6,'Leo','Vega'),(7,'Claudia','Castro'),(8,'Daniel','Molina'),
    (9,'Valeria','Iglesias'),(10,'Pablo','Ortega'),(11,'Inés','Prieto'),(12,'Mario','Santos')
  ) AS t(person_no, first_name, last_name)
) names
WHERE c.email_norm ~ '^runner[0-9]+@example\.test$'
  AND names.person_no = mod((regexp_match(c.email_norm, '^runner([0-9]+)@example\.test$'))[1]::INTEGER - 1, 12) + 1;

UPDATE public.contact
SET age = 18 + mod(contact_id * 5, 13)
WHERE merged_into IS NULL AND age IS NULL AND email_norm NOT LIKE 'brand.contact.%';

UPDATE public.contact
SET first_name = CASE mod(contact_id, 8)
  WHEN 0 THEN 'Elena' WHEN 1 THEN 'Javier' WHEN 2 THEN 'Aitana' WHEN 3 THEN 'Bruno'
  WHEN 4 THEN 'Nora' WHEN 5 THEN 'Adrián' WHEN 6 THEN 'Marta' ELSE 'Diego' END,
  last_name = CASE mod(contact_id, 7)
  WHEN 0 THEN 'Vega' WHEN 1 THEN 'Santos' WHEN 2 THEN 'Ruiz' WHEN 3 THEN 'Gil'
  WHEN 4 THEN 'Cano' WHEN 5 THEN 'López' ELSE 'Ramos' END,
  age = 25 + mod(contact_id, 8)
WHERE email_norm LIKE 'brand.contact.%';

UPDATE public.brand SET name = CASE brand_id
  WHEN 1 THEN 'Nike' WHEN 2 THEN 'Powerade' WHEN 3 THEN 'Be Levels' WHEN 4 THEN 'Innocent'
  WHEN 5 THEN 'Strava' WHEN 6 THEN 'New Balance' WHEN 7 THEN 'OxyRun' WHEN 8 THEN 'Running Findes'
  WHEN 9 THEN 'The Social Hub' WHEN 10 THEN 'Superchulo' WHEN 11 THEN 'TUMBAO' ELSE 'Maurten'
END
WHERE brand_id BETWEEN 1 AND 12;

UPDATE public.event
SET starts_at = (DATE '2026-08-07' + ((event_id - 1) / 2) * 7
  + CASE WHEN mod(event_id, 2) = 1 THEN 0 ELSE 2 END)::TIMESTAMP
  + CASE WHEN mod(event_id, 2) = 1 THEN TIME '19:00' ELSE TIME '09:00' END,
  published_at = ((DATE '2026-08-07' + ((event_id - 1) / 2) * 7
  + CASE WHEN mod(event_id, 2) = 1 THEN 0 ELSE 2 END - 10)::TIMESTAMP + TIME '12:00'),
  location = (ARRAY['Parque del Retiro, Madrid','Madrid Río, Madrid','Casa de Campo, Madrid','Parque del Oeste, Madrid'])[((event_id - 1) % 4) + 1],
  name = CASE
    WHEN mod(event_id, 5) = 0 THEN (ARRAY['VORTEX x Nike Track Night','Powerade Tempo Lab','Innocent Recovery Run','Be Levels Sunday Social'])[((event_id / 5 - 1) % 4) + 1]
    WHEN mod(event_id, 2) = 1 THEN 'Friday Club Run #' || lpad(event_id::TEXT, 2, '0')
    ELSE 'Sunday Long Run #' || lpad(event_id::TEXT, 2, '0')
  END;

UPDATE public.event_sponsorship
SET brand_id = 1 + ((sponsorship_id - 1) / 4),
    sponsorship_value_eur = CASE sponsorship_id
      WHEN 1 THEN 2500 WHEN 2 THEN 1000 WHEN 3 THEN 800 WHEN 4 THEN 500
      WHEN 5 THEN 1600 WHEN 6 THEN 900 WHEN 7 THEN 600 WHEN 8 THEN 400
      WHEN 9 THEN 1000 WHEN 10 THEN 700 WHEN 11 THEN 400 WHEN 12 THEN 250
      WHEN 13 THEN 900 WHEN 14 THEN 600 WHEN 15 THEN 350 ELSE 200
    END,
    status = CASE sponsorship_id
      WHEN 1 THEN 'completed' WHEN 2 THEN 'confirmed' WHEN 3 THEN 'proposed' WHEN 4 THEN 'completed'
      WHEN 5 THEN 'confirmed' WHEN 6 THEN 'completed' WHEN 7 THEN 'proposed' WHEN 8 THEN 'cancelled'
      WHEN 9 THEN 'completed' WHEN 10 THEN 'confirmed' WHEN 11 THEN 'proposed' WHEN 12 THEN 'cancelled'
      WHEN 13 THEN 'confirmed' WHEN 14 THEN 'completed' WHEN 15 THEN 'proposed' ELSE 'cancelled'
    END;

UPDATE public.ticket_orders
SET amount_eur = CASE
  WHEN event_id % 10 = 0 THEN 25.00
  WHEN event_id % 5 = 0 THEN (ARRAY[15.00,20.00,25.00])[(order_id % 3) + 1]
  ELSE amount_eur
END
WHERE payment_status = 'completed';

COMMIT;

SELECT 'runner profiles' AS check_name, count(*) AS records, min(age) AS min_age, max(age) AS max_age
FROM public.contact WHERE email_norm LIKE 'runner%@example.test';
SELECT brand.name, sum(s.sponsorship_value_eur) FILTER (WHERE s.status IN ('confirmed','completed')) AS earned_or_confirmed_eur
FROM public.brand JOIN public.event_sponsorship s USING (brand_id)
GROUP BY brand.name ORDER BY earned_or_confirmed_eur DESC;
SELECT event_type, count(*) FROM public.event GROUP BY event_type ORDER BY event_type;
