-- fix-8: a stored income suggestion always has a payment date from today on (São Paulo).
-- Data only, no schema change. ACCEPTED/REJECTED suggestions are kept.
DELETE FROM "investment_income_suggestions" AS s
USING "investment_income_events" AS e
WHERE s."event_id" = e."id"
  AND s."status" = 'PENDING'
  AND (e."payment_date" IS NULL OR e."payment_date" < (now() AT TIME ZONE 'America/Sao_Paulo')::date);
