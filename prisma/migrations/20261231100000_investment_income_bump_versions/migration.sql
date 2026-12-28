-- Spec 172 FR 19: the finance reads of the month, the daily balances and the dashboard now project the planned incomes
-- (investment incomes not received, pending income suggestions) as the estimated reinvestment of the months ahead, and the
-- reinvestment settings (account, category, on/off) decide whether and where that item shows. A write on any of them must
-- therefore bump the owner's finance data version, or a 304 could serve a stale month. Additive and non-destructive:
-- two trigger functions and three deferred constraint triggers, no data change, no column or table touched.
--
-- Already bumping before this migration: investment_income_series (115), investment_operations (115, when the asset has a
-- series), financial_financings, finance_goals, finance_goal_months, financial_recurrences (transfer series), financial
-- transactions and the inbox items (finance_bump_direct). `investment_reinvestment_settings` did not (spec 165 kept it out of
-- the finance versions) and gets its trigger here.

CREATE FUNCTION "finance_bump_investment_income"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "finance_bump_investment_asset"(CASE WHEN TG_OP = 'DELETE' THEN OLD."asset_id" ELSE NEW."asset_id" END);
  RETURN NULL;
END
$$;

CREATE FUNCTION "finance_bump_investment_suggestion"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "finance_bump_investment_asset"(CASE WHEN TG_OP = 'DELETE' THEN OLD."asset_id" ELSE NEW."asset_id" END);
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER "investment_incomes_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "investment_incomes" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_investment_income"();
CREATE CONSTRAINT TRIGGER "investment_income_suggestions_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "investment_income_suggestions" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_investment_suggestion"();
CREATE CONSTRAINT TRIGGER "investment_reinvestment_settings_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "investment_reinvestment_settings" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_direct"();
