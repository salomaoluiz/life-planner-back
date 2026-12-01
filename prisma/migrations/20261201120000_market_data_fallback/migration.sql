-- Spec 132: free fallback sources for market data (usage counters, event fetch order, last answers, close outcomes).
-- Down notes: event keys can be restored from `source` (`source || ':' || ticker || ':' || type || ':' || date`).
ALTER TYPE "QuoteSource" ADD VALUE IF NOT EXISTS 'YAHOO';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MARKET_DATA_SOURCE';
ALTER TYPE "NotificationModule" ADD VALUE IF NOT EXISTS 'INVESTMENT';

CREATE TABLE "market_data_usage" (
  "provider" VARCHAR(20) NOT NULL,
  "month" CHAR(7) NOT NULL,
  "calls" INTEGER NOT NULL DEFAULT 0,
  "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
  "last_success_at" TIMESTAMPTZ(6),
  "last_error_at" TIMESTAMPTZ(6),
  "last_error" VARCHAR(40),
  "circuit_open_until" TIMESTAMPTZ(6),
  CONSTRAINT "market_data_usage_pkey" PRIMARY KEY ("provider", "month"),
  CONSTRAINT "market_data_usage_calls_check" CHECK ("calls" >= 0)
);

CREATE TABLE "investment_event_fetches" (
  "market" "QuoteMarket" NOT NULL,
  "ticker" VARCHAR(20) NOT NULL,
  "fetched_at" TIMESTAMPTZ(6),
  "last_error_at" TIMESTAMPTZ(6),
  CONSTRAINT "investment_event_fetches_pkey" PRIMARY KEY ("market", "ticker")
);

CREATE TABLE "market_data_answers" (
  "kind" VARCHAR(30) NOT NULL,
  "market" VARCHAR(4) NOT NULL,
  "provider" VARCHAR(20) NOT NULL,
  "answered_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "market_data_answers_pkey" PRIMARY KEY ("kind", "market")
);

CREATE TABLE "market_data_close_outcomes" (
  "market" "QuoteMarket" NOT NULL,
  "date" DATE NOT NULL,
  "missing" INTEGER NOT NULL,
  CONSTRAINT "market_data_close_outcomes_pkey" PRIMARY KEY ("market", "date"),
  CONSTRAINT "market_data_close_outcomes_missing_check" CHECK ("missing" >= 0)
);

-- FR 14: event keys lose the source. Winner per (market, ticker, type, date): has suggestions, else newest.
WITH ranked AS (
  SELECT e."id",
         e."market"::text || ':' || e."ticker" || ':' || e."type"::text || ':' || to_char(e."ex_date", 'YYYY-MM-DD') AS new_key,
         row_number() OVER (
           PARTITION BY e."market", e."ticker", e."type", e."ex_date"
           ORDER BY (EXISTS (SELECT 1 FROM "investment_income_suggestions" s WHERE s."event_id" = e."id")) DESC, e."fetched_at" DESC, e."id"
         ) AS position,
         EXISTS (SELECT 1 FROM "investment_income_suggestions" s WHERE s."event_id" = e."id") AS has_suggestions
  FROM "investment_income_events" e
), gone AS (
  DELETE FROM "investment_income_events" WHERE "id" IN (SELECT "id" FROM ranked WHERE position > 1 AND NOT has_suggestions) RETURNING "id"
)
UPDATE "investment_income_events" e
SET "event_key" = CASE WHEN r.position = 1 THEN r.new_key ELSE r.new_key || ':' || e."id" END
FROM ranked r
WHERE r."id" = e."id" AND r."id" NOT IN (SELECT "id" FROM gone);

WITH ranked AS (
  SELECT e."id",
         e."market"::text || ':' || e."ticker" || ':' || e."type"::text || ':' || to_char(e."record_date", 'YYYY-MM-DD') AS new_key,
         row_number() OVER (
           PARTITION BY e."market", e."ticker", e."type", e."record_date"
           ORDER BY (EXISTS (SELECT 1 FROM "investment_event_suggestions" s WHERE s."event_id" = e."id")) DESC, e."fetched_at" DESC, e."id"
         ) AS position,
         EXISTS (SELECT 1 FROM "investment_event_suggestions" s WHERE s."event_id" = e."id") AS has_suggestions
  FROM "investment_corporate_events" e
), gone AS (
  DELETE FROM "investment_corporate_events" WHERE "id" IN (SELECT "id" FROM ranked WHERE position > 1 AND NOT has_suggestions) RETURNING "id"
)
UPDATE "investment_corporate_events" e
SET "event_key" = CASE WHEN r.position = 1 THEN r.new_key ELSE r.new_key || ':' || e."id" END
FROM ranked r
WHERE r."id" = e."id" AND r."id" NOT IN (SELECT "id" FROM gone);
