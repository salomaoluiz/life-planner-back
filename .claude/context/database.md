# Database (Postgres + Prisma 7)

- Schema: `prisma/schema.prisma` (generator `prisma-client`, output `generated/prisma`, `moduleFormat = "cjs"`, `previewFeatures = ["relationJoins"]` (enables `relationLoadStrategy`, see `data.md`); datasource has no `url` — the connection is built from `DB_*` in `prisma.config.ts` and, at runtime, in `Database`).
- Migrations dir: `prisma/migrations` (committed: `20261004000000_baseline_user`, `20261004000100_family`). **A database that already has `"User"` (created by `db push`) must run `yarn prisma migrate resolve --applied 20261004000000_baseline_user` once before `migrate deploy` / `yarn start`.** `yarn start` runs `prisma migrate deploy` first (`prestart`); the Dockerfile runs `yarn prisma generate` at build.
- Commands: `yarn prisma generate`, `yarn prisma migrate dev --name <change>` (local), `yarn prisma migrate deploy` (CI/prod). Needs `DB_*` in `.env`.

## Current models

`User { id uuid, email unique, name, password_hash, photo_url?, created_at?, updated_at? }`.
`Family` (table `families`: `id, name, owner_id → User ON DELETE CASCADE, created_at, updated_at`) and `FamilyMember` (table `family_members`, base columns + `invite_expires_at timestamptz?` (migration `20261005000100_family_member_invites`; `invite_token` stores the **SHA-256 hex hash**, never the raw token; also unique `(family_id, user_id)`): `id, family_id → families CASCADE, email, user_id? → User CASCADE, joined_at?, invite_token? unique, created_at, updated_at`, unique `(family_id, email)`). Spec 004 may add columns in its own migration but must not redefine these. Ids and FKs are `text` holding UUID strings because `User.id` is `text`.

`UserSession` (`user_sessions`, spec 027: `id, user_id → User ON DELETE CASCADE, token_hash unique` (SHA-256 of the current refresh token), `previous_token_hash? unique` (one back, accepted once as the lost-response grace), `retired_token_hash? unique` (two back, presenting it = copied token → session deleted), `device_name? varchar(100), last_used_at` (indexed, sliding idle window + purge), `rotated_at?, created_at`; migration `user_sessions`). Raw refresh tokens are never stored.

Enums `OwnerType` (`USER` | `FAMILY`) and `AccountStatus` (`ACTIVE` | `ARCHIVED`). `FinancialAccount` (table `financial_accounts`: `id, name, icon, initial_balance int cents (set on create), ledger_balance int cents (initial + every transaction, internal), status, owner, owner_id (no FK), created_at, updated_at`, index `(owner, owner_id)`; migration `finance_accounts`). Enum `TransactionType` (`EXPENSE` | `INCOME`) and `FinancialCategory` (`financial_categories`: name, icon, `icon_color` default `#000000`, type, `parent_id` self-FK `ON DELETE CASCADE`, `depth_level` computed by the use case, owner, owner_id; migration `finance_categories`). `FinancialTransaction` (`financial_transactions`: description, `value` int cents, `date` `@db.Date`, type, `account_id`/`category_id` FKs both `RESTRICT`, owner, owner_id, index `(owner, owner_id, date)`; migration `finance_transactions`).

Stock (spec 116): enum `StockUnit` (members lowercase `unit|kilogram|liter` with NO `@map`: the Prisma client validates enum args against member names), `StockMovementType` (`ENTRY|CONSUME|OPEN|DISCARD|ADJUST|INITIAL`) and `StockMovementReason`. `stock_items` (`id, owner, owner_id` (no FK), `description, unit, brand?, barcode?, notes?, category_id?, location_id?` (FK SET NULL), `min_quantity?, ideal_quantity?` numeric(14,3) with CHECKs (ideal > min, null when `stock_only`), `opened_shelf_life_days?` 1–3650, `warn_days_closed` 7, `warn_days_opened` 1 (0–365), `stock_only`, `name_embedding vector(1024)?`; pgvector is `Unsupported` in Prisma and only touched by raw SQL in `StockSuggestionDatasource`; GIN trigram index on `immutable_unaccent(lower(description || ' ' || coalesce(brand,'')))` and HNSW cosine index). `stock_lots` (`item_id` cascade, `quantity` numeric(14,3) ≥ 0, `expiration_date`/`purchase_date`/`opened_at` `date`, partial index where quantity > 0), `stock_movements` (immutable: no `updated_at`; `lot_id`, signed `quantity`, `reason?`, `note` ≤ 200, `user_id` SET NULL, index `(item_id, created_at DESC, id DESC)`), `stock_categories` (tree, `finance_category_id?` SET NULL, status `AccountStatus`, unique `(owner, owner_id, coalesce(parent_id,''), lower(name))`), `stock_locations` (spec 125: `parent_id` FK CASCADE, unique `(owner, owner_id, coalesce(parent_id,''), lower(name))`; both tables carry `color` varchar(7) with CHECK `^#[0-9A-Fa-f]{6}$` and `icon` varchar(64) (a `category_icons.name`, validated in the use case); migration `stock_catalog_appearance` backfills by suggestion name (pt-BR/en-US), children of a matched parent copy its color and icon, everything else gets `#8A8F98`/`package-variant`, and adds the stock/home icons to group `HOME`). Migration `stock_item_base` needs the `vector` extension, moves every item's quantity/dates into one lot + an `INITIAL` movement (gram/milliliter ÷ 1000 into kg/L) and drops the old columns; it is not reversible after that (restore the backup). The stock tables carry no owner-version trigger yet (spec 092 gate exempts them; ETag for stock is a follow-up).
Stock quick movement (spec 117): `stock_items.quick_step numeric(14,3)` (CHECK > 0), `stock_movements.gesture_id` / `client_id` (uuid, index on `gesture_id`, partial unique `(user_id, client_id) WHERE client_id IS NOT NULL`) and index `(created_at)` for the frequent-items query; undo deletes the movement rows of one gesture (the only exception to the immutability of 116).

Stock shopping lists (spec 118): `stock_shopping_lists` (partial unique `(owner, owner_id, lower(name)) WHERE status = 'ACTIVE'` and `(owner, owner_id) WHERE is_default`, CHECK default is not archived), `stock_shopping_list_rows` (partial unique `(list_id, item_id) WHERE item_id IS NOT NULL`; CHECKs: quantity > 0, text rows carry description + unit and are MANUAL, price only on text rows), `stock_restock_dismissals` (PK `item_id`), enum `ShoppingListRowOrigin`, and on `stock_items` `shopping_list_id` (FK SET NULL, CHECK null when `stock_only`) and `estimated_unit_price_cents` (CHECK 1–99 999 999). No owner-version triggers: stock reads carry no ETag yet (`scripts/owner-version.coverage.test.ts` exempts the table).

Enum `CreditCardBrand` (`VISA|MASTERCARD|ELO|AMEX|OTHER`) and `FinancialCreditCard` (`financial_credit_cards`: `id, title, limit` int cents, `brand, closing_day/due_day` smallint, `payment_day?` smallint, `color` `#RRGGBB`, `last_digits?` char(4), `status` (reuses `AccountStatus`), `owner, owner_id` (no FK; no link to accounts), `created_at, updated_at`, index `(owner, owner_id)`; migration `finance_credit_cards`). Invoices are computed, not stored.

## Conventions

- Model names PascalCase, **column/field names snake_case** (matches existing `password_hash`, `photo_url`), `id String @id @default(uuid())`, `created_at DateTime? @default(now())`, `updated_at DateTime? @updatedAt`.
- Money is stored as integer minor units (cents, BRL implied) in Postgres `integer`; `owner_id` of owned rows has no FK (it points to a user or a family).
- Owned rows (finance, stock) follow the shared owner model: `owner` (`USER` | `FAMILY`) + `owner_id`, same naming as the frontend's Supabase tables (see `integration.md`). Prisma `enum` for fixed sets.
- Add `@@map("table_name")` / `@map` only if a table must match an existing external name; otherwise keep Prisma defaults consistent with `User`.
- Never edit a migration that was already applied/committed; add a new one.

## Changing a column — update together

Prisma schema + migration → `yarn prisma generate` → datasource payloads → mapper `toDomain`/`toPersistence` → entity (+ fixture) → application/API DTOs → tests → frontend contract (`integration.md`).

## Frontend note

The frontend's current data lives in Supabase (`../life-planner/docs/database/*.md`, with RLS, triggers and `validate_owner`). Those rules do **not** exist here: this API must enforce ownership/family-membership checks itself in use cases.

### Account balance from transactions (spec 028)

Migration `account_balance_from_transactions`: `financial_accounts.balance` becomes `initial_balance` and `ledger_balance` is recomputed from the transactions. `FinancialCategory.owner/owner_id/type` are nullable, plus `system_key` (enum `SystemCategoryKey`, unique) and `exclude_from_totals`; the CHECK `financial_categories_system_shape_check` keeps user categories fully populated and system categories owner-less and parent-less. The seed row `00000000-0000-4000-8000-000000000001` is `BALANCE_ADJUSTMENT` (mirrored by `SYSTEM_CATEGORY_IDS` in the domain). Transactions index `(account_id, date)` replaces the `account_id` index.

```sql
-- drift check: must return no rows
SELECT a.id FROM financial_accounts a
WHERE a.ledger_balance <> a.initial_balance + COALESCE((
  SELECT SUM(CASE WHEN t.type = 'INCOME' THEN t.value ELSE -t.value END)
  FROM financial_transactions t WHERE t.account_id = a.id), 0);
```

Rollback (manual, Prisma has no down step): `ALTER TABLE financial_accounts ADD COLUMN balance INTEGER NOT NULL DEFAULT 0; UPDATE financial_accounts SET balance = ledger_balance - COALESCE((SELECT SUM(CASE WHEN t.type='INCOME' THEN t.value ELSE -t.value END) FROM financial_transactions t WHERE t.account_id = financial_accounts.id AND t.date > CURRENT_DATE), 0);` then drop `initial_balance`, `ledger_balance`, the category columns/constraint/seed row and restore the `account_id` index (and `NOT NULL` on category `owner`, `owner_id`, `type` after deleting the seed row and any adjustment transactions).

### Card purchases and invoice payments (spec 029)

Migrations `invoice_payment_system_key` (enum value only: a new enum value can't be used in the transaction that adds it) and `credit_card_purchases_and_payments`. `financial_transactions.account_id` is nullable; new `credit_card_id` (FK RESTRICT) and `invoice_month` char(7) with CHECKs `num_nonnulls(account_id, credit_card_id) = 1` and `(credit_card_id IS NULL) = (invoice_month IS NULL)`, index `(credit_card_id, invoice_month)`. New table `financial_credit_card_invoice_payments` (`FinancialInvoicePayment`: unique `(credit_card_id, invoice_month)`, `amount` frozen, `paid_on`, enum `InvoicePaymentMethod` ACCOUNT|EXTERNAL, `account_id?`, unique `transaction_id?`, owner = the card's owner). Seed system category `INVOICE_PAYMENT` (`00000000-0000-4000-8000-000000000002`, type EXPENSE, `exclude_from_totals`).

### Installment plans (spec 030)

Migration `installment_plans`: table `financial_installment_plans` (`FinancialInstallmentPlan`: card and category FKs RESTRICT, `total_value` = the total of the last split, `installment_count` smallint, `date` = purchase date, owner of the card) and `financial_transactions.installment_plan_id` (FK RESTRICT) / `installment_number` smallint with CHECKs (`(plan IS NULL) = (number IS NULL)`, a plan row has `credit_card_id`) and unique `(installment_plan_id, installment_number)`. SQL generated with `prisma migrate diff --from-schema … --to-schema …` (do NOT run `migrate dev` against the shared dev DB: it asks to reset on drift); apply with `yarn prisma migrate deploy`.

### Card credits (spec 032)

Migrations `card_credit_system_keys` (enum values) and `card_credits`: table `financial_installment_prepayments` (`FinancialInstallmentPrepayment`: unique plan, `target_invoice_month`, `original_months jsonb`, unique `discount_transaction_id`, `date`, owner), columns on `financial_transactions` (`refunded_transaction_id`, `refunded_plan_id`, `prepayment_id`, `payment_method`, unique `paid_from_transaction_id`, all FKs RESTRICT), seeds `…0003` `INSTALLMENT_PREPAYMENT_DISCOUNT`, `…0004` `CARD_REFUND`, `…0005` `CARD_EARLY_PAYMENT` (type INCOME, mirrored by `SYSTEM_CATEGORY_IDS`) and CHECKs: INCOME on a card only for those three categories; `payment_method` only (and always) on early payments; `paid_from_transaction_id` iff `payment_method = 'ACCOUNT'`.

Migration `transaction_paid` (spec 033): `financial_transactions.paid boolean NULL` (stored for account rows, `NULL` for card rows; CHECK `(credit_card_id IS NULL) = (paid IS NOT NULL)`), partial index `(account_id, date) WHERE paid = false` for the projected balance, existing account rows backfilled (`date <= CURRENT_DATE` → paid, system-category rows always paid) and `ledger_balance` recomputed as `initial_balance + Σ signed(paid rows)`. Rollback: drop the index, constraint and column, then recompute `ledger_balance` over all account rows (spec 028 rule).

### Recurring transactions (spec 034)

Migration `recurring_transactions`: enums `RecurrenceFrequency`, `RecurrenceStatus`; table `financial_recurrences` (`FinancialRecurrence`: template description/value/type/category, `account_id` XOR `credit_card_id` (CHECK, card ⇒ EXPENSE), `frequency`, `start_date`, `end_date` (CHECK ≥ start), `first_number`, `last_generated_number` (position inside the series), `next_occurrence_date`, `skipped_numbers int[]` (displayed occurrence numbers), `status`, owner); `financial_transactions.recurrence_id` (FK RESTRICT) / `occurrence_number` (row number = `first_number - 1 + position`) with CHECKs (both set or both null, never with an installment plan) and unique `(recurrence_id, occurrence_number)`. Index `(owner, owner_id, status, next_occurrence_date)` serves the materialization read. Generated with `prisma migrate diff` + the CHECKs appended by hand. Rollback: drop the FK columns, the table and the enums (real rows stay as normal transactions).

`financial_credit_cards.payment_account_id` (spec 035): nullable uuid FK to `financial_accounts`, `ON DELETE SET NULL`, index; migration `card_payment_account`, no backfill.

### Category scopes (spec 038)

Migration `financial_tags` (spec 043): `financial_tags (name varchar(30), owner, owner_id, all_scopes, creator_id)` with a partial unique index `(owner, owner_id, lower(name)) WHERE all_scopes = false`, `financial_tag_scopes` (like the category scopes), and the link tables `financial_transaction_tags` / `financial_recurrence_tags` (`position`, composite PK, cascade on both sides, index on `tag_id`). Installment plans carry no tags: their rows do.

Migration `category_all_scopes`: `financial_categories.all_scopes boolean default false`, `creator_id text?`, and `financial_category_scopes (category_id → financial_categories CASCADE, owner, owner_id)` unique `(category_id, owner, owner_id)`, index `(owner, owner_id)`. Single-scope rows have no scope rows; every row of an ALL tree has its own.

### Currency columns (spec 040)

`currency VARCHAR(3) NOT NULL DEFAULT 'BRL'` on `financial_accounts`, `financial_credit_cards`, `financial_transactions`, `financial_recurrences` and `financial_installment_plans` (migration `20261020000200_currency_per_transaction`). Validated in code against `SUPPORTED_CURRENCIES` (no enum); a new code needs no migration. Every transaction row equals the currency of its account/card; generated rows copy the series/plan currency. Money stays integer minor units.

Migration `archived_at` (spec 052): `financial_accounts.archived_at` and `financial_credit_cards.archived_at` `timestamptz NULL`. Set to `now()` by the update use cases on `ACTIVE → ARCHIVED`, cleared on `ARCHIVED → ACTIVE`, untouched otherwise (`archivedAtFor`). Backfill: already archived rows got `archived_at = updated_at` (approximation). The archive day is the `America/Sao_Paulo` calendar date (grouped SQL; `archivedAtFor` sets the column); the dashboard totals count a source only before it; balances use active accounts only.

## Icon catalog (spec 058)

`category_icons` is global and seeded by the migration `20261030000100_category_icons` (generated from `prisma/data/category-icons.json` by `scripts/build-category-icons-migration.mjs`). The migration creates the extensions `unaccent` and `pg_trgm` (the database role must be able to `CREATE EXTENSION`), the `IMMUTABLE` wrappers `immutable_unaccent` and `immutable_array_to_string` (generated columns need immutable functions; `array_to_string` is only stable), and the generated columns `search_text` (lowercase, unaccented text) and `search` (`tsvector`, `simple`), with a GIN index on `search` and a GIN trigram index on `search_text`. Prisma maps both as `Unsupported`; they are read with raw SQL only.

Migration `transactions_list_index` (spec 078): `financial_transactions.created_at` is `timestamptz(3)` (the page cursor is built from a JS Date, so it must not carry microseconds); raw-SQL partial index `financial_transactions_account_list_idx (owner, owner_id, date DESC, created_at DESC, id DESC) WHERE credit_card_id IS NULL` serves the account list keyset order (Prisma cannot express partial indexes: it stays out of `schema.prisma`, like `financial_transactions_unpaid_idx`; do not let `migrate dev` drop it); the redundant `financial_transactions_recurrence_id_idx` and `financial_transactions_installment_plan_id_idx` are dropped (the unique `(recurrence_id, occurrence_number)` and `(installment_plan_id, installment_number)` cover them).

Migration `upcoming_unpaid_index` (spec 082): raw-SQL partial index `financial_transactions_owner_unpaid_idx (owner, owner_id, date) WHERE paid = false` serves the unpaid read of `/finance/upcoming` (overdue has no lower date bound); like the other partial indexes it stays out of `schema.prisma`. `financial_transactions_unpaid_idx (account_id, date)` stays: the account-based unpaid reads still use it.

### Stored card invoice totals (spec 090)

Owner data versions (spec 092, migration `finance_owner_versions`): table `finance_owner_versions` (`FinanceOwnerVersion`: PK `(owner, owner_id)`, `version` bigint, `updated_at`; a missing row is version 0). **Bumped by database triggers, not by an application helper** (deviation from the spec's recommended default, so no write path can forget it): a `DEFERRABLE INITIALLY DEFERRED` row-level constraint trigger per table (`finance_bump_direct` on accounts, cards, transactions, invoice payments, recurrences, installment plans, prepayments and the category/tag scope tables; `finance_bump_category` / `finance_bump_tag` also bump every owner in the scope rows; `finance_bump_transaction_tag` / `finance_bump_recurrence_tag` bump the owner of the row). Deferred to commit and deduplicated per transaction and owner through the transaction-local setting `lp.finance_bumped`, so the version row is locked only at commit and written once per owner. Raw SQL writes (`$executeRaw`, `batchUpdate`) bump too, since the triggers sit on the tables. `scripts/owner-version.coverage.test.ts` fails when a new owned finance table has no trigger. Rollback: revert the code; the table and triggers can stay.

Migration `card_invoice_totals`: table `financial_card_invoice_totals` (`FinancialCardInvoiceTotal`: PK `(credit_card_id, invoice_month)`, FK to `financial_credit_cards` `ON DELETE CASCADE`, `income`, `expense`, `early_paid`, `purchase_count` integers, `updated_at`), backfilled by `INSERT ... SELECT ... GROUP BY` in the migration. Same aggregation as `sumCardInvoices`: every card row, no exclusions (`income` = INCOME rows, `expense` = EXPENSE rows, `early_paid` = rows of the `CARD_EARLY_PAYMENT` system category, `purchase_count` = all rows). `early_paid` is an addition to the spec's column list: `sumCardInvoices` returns it and spec 091 needs it to read the table. Shadow mode: written by the write transactions, read by nobody until spec 091. Check: `yarn perf:invoice-totals:check` (read-only, whole dev database, exit 0 in sync / 1 mismatches / 2 could not run). Rollback: revert the code; the table can stay unused or be dropped by a follow-up migration.

## Projected card purchases (spec 096)

`financial_transactions.projected` and `financial_recurrences.projected` (`boolean NOT NULL DEFAULT false`) with CHECKs: a projected row is a card EXPENSE with no installment plan, refund, prepayment or payment method; a projected series is a card EXPENSE series. `financial_card_invoice_totals` gains `projected_amount` and `projected_count`; its `income/expense/early_paid/purchase_count` count effective rows only and the row stays while `purchase_count + projected_count > 0` (`refreshCardInvoiceTotals`; `yarn perf:invoice-totals:check` compares all columns).

## Transfers (spec 098)

`financial_transfers` (CHECKs: accounts differ, `date_in >= date_out`, positive amounts/fee, notes <= 1000; account FKs `SET NULL`, recurrence FK `RESTRICT`, unique `(recurrence_id, occurrence_number)`), `financial_transactions.transfer_id` (FK `RESTRICT`, indexed; transfer rows carry no `recurrence_id`, so the series position lives on the transfer), `financial_recurrences.to_account_id` (indexed, CHECK exclusive with `credit_card_id`) and `amount_in`. The enum values were added in `20261109000100` and the categories seeded in `20261109000200` (a new enum value cannot be used in the transaction that adds it); fixed ids `…0006` (out), `…0007` (in), `…0008` (fee) mirror `SYSTEM_CATEGORY_IDS`.

## Investments (spec 102)

Migrations `20261109000400` (enum values `INVESTMENT_CONTRIBUTION`, `INVESTMENT_REDEMPTION`), `20261109000500` (tables and the two seeded system categories, ids `…0009` and `…000a`, `exclude_from_totals = true`) and `20261109000600` (trigger). Tables: `investment_assets` (partial unique `(owner, owner_id, ticker) WHERE ticker IS NOT NULL`), `investment_operations` (`quantity numeric(18,8)`, `unit_price numeric(20,8)`, CHECKs `quantity > 0`, `unit_price > 0`, `total >= 0` and `NOT generate_transaction OR account_id IS NOT NULL`; `account_id`/`transaction_id` FKs `SET NULL`, `transaction_id` unique), `investment_operation_fees` (CHECKs `amount > 0` and `kind <> 'OTHER' OR description IS NOT NULL`) and `investment_valuations` (unique `(asset_id, date)`). The `BEFORE UPDATE` trigger `investment_operations_clear_link` turns `generate_transaction` off (and clears `transaction_id`) when the FK nulls `account_id`, so deleting an account (spec 024 purge) never breaks the CHECK. The dashboard totals SQL skips categories with `exclude_from_totals`.

## Investment quotes (spec 104)

Migration `20261110000100`: enums `QuoteMarket` (`B3|US`) and `QuoteSource` (`BRAPI|FINNHUB`); market-data tables with NO owner (shared by every user): `investment_quotes` (latest quote per `(market, ticker)`: price, previous close, change %, day range, `quoted_at` = market timestamp, `fetched_at`, `last_error_at`, `missing_days`, `unavailable`), `investment_price_history` (one close per `(market, ticker, date)`, date = market calendar day), `fx_rates` (latest per pair) and `fx_rate_history` (one rate per `(pair, date)`); `investment_operations.fx_rate numeric(12,6)` (BRL per USD, CHECK `> 0`, null for BRL assets). Tracked symbols are read with raw SQL (`QuoteDatasource.findTrackedSymbols`).

Migration `20261110120000` (spec 105): enums `InvestmentFixedIncomeProduct|Liquidity|RateMode|RedemptionKind`, `InvestmentFeeKind` gains `INCOME_TAX` and `IOF` (system-only); tables `investment_fixed_income_terms` (1:1 with the asset, PK `asset_id`, CHECK `liquidity_date` only for `GRACE_PERIOD`, index on `maturity_date`), `investment_fixed_income_rates` (unique `(asset_id, start_date)`, CHECK per mode on the nullable percentage columns, `effective_rate numeric(12,6)`) and `investment_fixed_income_adjustments` (unique `(asset_id, date)`, CHECK `gross_amount > 0`); `investment_operations.redemption_kind` and `net_amount` (SELL rows of calculated titles). All FKs cascade from the asset.

## Investment income (spec 107)

Migration `20261110130000`: enums `InvestmentIncomeType` (`DIVIDEND|JCP|YIELD|INTEREST|OTHER`), `InvestmentSuggestionStatus` (`PENDING|APPROVED|REJECTED|DISMISSED`) and `TransactionExternalLock` (`INVESTMENT`); `financial_transactions.external_lock` (generic, nullable: finance refuses to edit or delete such a row, `EXTERNALLY_LOCKED`). Tables: `investment_incomes` (per asset; `net_amount` integer cents mirrors the row, `transaction_id` and `suggestion_id` unique with `SET NULL`, CHECKs `quantity > 0`, `amount_per_unit > 0`, `net_amount > 0`, `notes` ≤ 1000; status is NOT stored, it is the row's `paid`), `investment_income_events` (market data without owner, unique `event_key` = source + ticker + type + ex-date) and `investment_income_suggestions` (unique `(asset_id, event_id)`, cascade from the asset and the event). Every income write runs in ONE `$transaction` with its finance row and the ledger (`IncomeDatasource.writeIncome`/`deleteIncome` through `financeLink`); `removeAssets` deletes the income rows too; operation writes recompute pending suggestion quantities (`recomputeSuggestions`).

## Investment corporate events (spec 108)

Two migrations (PostgreSQL cannot use a new enum value in the transaction that adds it): `20261111100000` adds `SPLIT|REVERSE_SPLIT|BONUS` to `InvestmentOperationType`; `20261111100100` creates enum `InvestmentCorporateEventType`, makes `quantity|unit_price|gross|fees_total|total` of `investment_operations` nullable and adds `ratio_from`, `ratio_to`, `bonus_percent`, `bonus_unit_cost`, `fraction_of_operation_id` (unique self FK, `SET NULL`) and `event_suggestion_id` (unique FK, `SET NULL`). CHECKs: BUY/SELL carry every money field and no event field; events carry none of them, no account and `generate_transaction = false`; SPLIT `ratio_to > ratio_from`, REVERSE_SPLIT `ratio_to < ratio_from`, BONUS `0 < bonus_percent <= 1000`; `fraction_of_operation_id` only on `SELL`; `unit_price > 0` is relaxed for fraction sales (a zero-value write-off). Tables `investment_corporate_events` (market data without owner, unique `event_key` = source + ticker + type + data-com) and `investment_event_suggestions` (unique `(asset_id, event_id)`, cascade from the asset, `status` reuses `InvestmentSuggestionStatus`). Every event write, fraction sale and delete is ONE `$transaction`; `assertPositionValid` (`data/datasource/corporateEvent`) re-runs the calculator over the asset inside it.

## Investment conversions (spec 112)

- Migrations `20261116115900_investment_conversion_enum` (own migration for the enum values) and `20261116120000_investment_conversions`: table `investment_conversions` (unique `from_asset_id`, index `to_asset_id`, CHECKs: different assets, positive ratios, cash fields together), columns `conversion_id`, `conversion_cost`, `fraction_quantity`, `fraction_cost`, `cash_cost` on `investment_operations`, unique `(conversion_id, type)`, and `investment_operations_kind_check` rewritten with the two conversion branches (OUT carries money fields only with a cash part, IN never).

## Market indexes (spec 113)

- Migration `20261116130000_market_indexes`: enum `MarketIndexSeries`, `market_index_values` (no owner; unique `(series, date)`, `value numeric(14,8)`, `source` `BCB_SGS|BCB_FOCUS`, `fetched_at`), `market_index_fetches` (PK `series`, `last_success_at`, `last_attempt_at`, `last_error` short code such as `HTTP_503`, `TIMEOUT`, `OUT_OF_RANGE`). Both are filled ONLY by `RefreshMarketIndexesUseCase` (`MarketIndexDatasource.upsertValues` is one `INSERT … ON CONFLICT` per 1000 rows).
- `investment_fixed_income_rates.index_rate` stays nullable but is never written or read; the CHECK `investment_fixed_income_rates_mode_check` no longer mentions it. `effective_rate` is a snapshot for indexed modes. A later spec drops the column.

- Migration `20261117120000_recurrence_unit_interval` (spec 114): enum `RecurrenceUnit`; `financial_recurrences.frequency_unit` + `frequency_interval` (CHECK `financial_recurrences_frequency_interval_check`: DAY 1–365, WEEK 1–52, MONTH 1–24, YEAR 1–10) replace `frequency` and the dropped enum `RecurrenceFrequency`. Backfill: WEEKLY→WEEK/1, BIWEEKLY→WEEK/2, MONTHLY→MONTH/1, YEARLY→YEAR/1, no date or counter changes. Rollback (manual, in the migration footer) refuses rules without a legacy equivalent.

## Income series (spec 115)

Migration `investment_income_series`: enum `InvestmentIncomeSeriesEndReason` (`END_DATE|POSITION_ZERO|MANUAL|SPLIT`), table `investment_income_series` (asset FK cascade, `frequency_unit` reuses `RecurrenceUnit`, CHECKs: interval per unit, offset 0-90, amount > 0, end date >= first, account/category present iff `with_finance`, notes <= 1000, `ended_at` iff `end_reason`; partial index on `asset_id WHERE ended_at IS NULL`) and on `investment_incomes`: `received` (NOT NULL, backfilled from the row's `paid`, `false` when the row is gone), `series_id` (FK cascade), `occurrence_number`, unique `(series_id, occurrence_number)`, CHECK that both are set together. An income without a finance row has `transaction_id` null.

The same migration adds deferred triggers `investment_income_series_bump_version` (any series write) and `investment_operations_bump_version` (an operation write on an asset that has a series in finance) that bump `finance_owner_versions` of the asset's owner, because finance reads merge the projected incomes of the series (spec 092/115).

Spec 119 migrations `20261119120000_split_system_key` and `20261119120100_split_transactions`: `financial_splits`, `financial_transactions.split_id/description_inherited/split_position`, CHECKs (`value > 0` or a part with `value <> 0`; a part has no installment/transfer/projected/prepayment/refund/recurrence), `financial_recurrence_parts` + `_part_tags` and `financial_recurrences.split` (tables only, unused yet), the seeded `SPLIT_ADJUSTMENT` category and owner-version triggers.

## Spec 120 tables

`stock_markets`, `stock_purchases`, `stock_purchase_rows`, `stock_purchase_events` (bigserial id, unique `client_id`), `stock_price_history`; nullable `stock_purchase_id` (uuid FK, SET NULL) on `financial_splits` (unique) and `financial_transactions`; `default_market_id`/`default_finance_category_id` on `stock_shopping_lists`. Migration `20261123120000_stock_shopping_mode_and_closing`. Stock tables carry no owner-version trigger (no stock ETag yet). Spec 138 (migration `20261203120000_stock_purchase_closing_draft`): `closing_device_id`, `closing_draft` jsonb, `closing_draft_updated_at/by` on `stock_purchases` plus FKs (SET NULL) on `closing_by` and `closing_draft_updated_by` (orphan closers cleared first).

## Stock barcodes and AI usage (spec 121)

Migration `20261123140000_stock_barcode_and_ai_usage`: normalizes `stock_items.barcode` (trim, no spaces/hyphens, 12 digits → 13, uppercase; codes that do not fit stay as typed), moves the code of duplicates inside one owner into their `notes` (the most recently updated item keeps it), creates the partial unique index `stock_items_owner_barcode_key (owner, owner_id, barcode) WHERE barcode IS NOT NULL` (SQL only, Prisma cannot model it), adds `stock_purchase_rows.barcode varchar(64)` and `ai_usage_daily (user_id, day, kind LIGHT|SEARCH, count, updated_at)` with PK `(user_id, day, kind)` and an FK cascade to `"User"`. Counters are incremented by one `INSERT … ON CONFLICT … DO UPDATE … WHERE count < limit RETURNING` statement; rows older than 30 days are deleted on the first call of a day.

## Stock forecast and waste (spec 123)

Migration `20261125120000_stock_forecast_and_waste`: enums `StockForecastStatus` (`OK`, `INSUFFICIENT_DATA`, `NO_CONSUMPTION`), `StockDiscardValueSource` (`LOT`, `ITEM_LAST`, `NONE`) and `ShoppingListRowOrigin` + `FORECAST`; `stock_items.forecast_*` (status, daily rate numeric(14,6), min/empty dates, leftover lot FK `SET NULL` + quantity + date, waste ratio 90d, computed on), written only by `ForecastSync`; `stock_lots.unit_price_cents` + `currency` (CHECK: both or none, price > 0), `leftover_dismissed_at/quantity`; `stock_movements.unit_price_cents` (ENTRY only) and `value_cents/currency/value_source` (DISCARD only: `(type = 'DISCARD') = (value_source IS NOT NULL)`, value ≥ 0 needs a currency); `stock_shopping_lists.purchase_interval_days` (default 7, CHECK 1–90). Partial index `stock_movements_discard_idx (item_id, created_at) WHERE type = 'DISCARD'` serves the 90-day waste read and the Waste screen. Backfill in the migration: lot and ENTRY prices from closed purchases (quantity-weighted, half-up, one currency per lot) and `value_source = NONE` for the DISCARD history (not re-priced). `FORECAST` rows reuse the 118 CHECK (an item row). The forecast window read is one grouped statement over `stock_movements` (index `(item_id, created_at DESC, id DESC)`), the writes one `UPDATE ... FROM (VALUES)` per 500 items. Rollback: delete the `FORECAST` rows, then drop the columns, indexes, constraints and enums.

## Notifications (spec 124, migration `20261125180000_generic_push_notifications`)

Enums `PushProvider`, `DevicePlatform`, `NotificationType`, `NotificationKind`, `NotificationModule`, `NotificationItemState`, `DeliveryStatus`. Tables (all cascade from `User`): `notification_devices` (unique `token`, CHECK web keys iff `WEB_PUSH`, index `last_seen_at`), `notification_preferences` (one row per user, created on the first change; CHECK ranges; indexes `summary_minute`, `last_summary_on`), `notification_family_preferences` (rows only for the switches that were touched; also cascades from `families`), `notifications` (index `(user_id, created_at DESC, id DESC)`, partial unread index, `created_at`), `notification_items` (snapshot `jsonb`, `dedupe_key` index `(user_id, dedupe_key)`, `(owner, owner_id)` for family removal) and `notification_deliveries` (partial indexes for PENDING by `next_attempt_at` and SENT with a ticket). The migration SQL was written without a reachable database: apply it locally before relying on it. A user with no preference row is read with the defaults (`COALESCE` in `findDue`).

**Spec 131 (migrations `20261130120000_delivery_delivered_status` and `20261130120100_push_delivery_confirmation`):** `DeliveryStatus` gains `DELIVERED` (own migration); `notification_deliveries.delivered_at` and `resend_count smallint` (CHECK 0–3); partial index `notification_deliveries_resend_idx (next_attempt_at) WHERE status = 'SENT' AND resend_count < 3` and `(device_id, delivered_at)`. Rows already `SENT` at deploy get `resend_count = 3` (never resent). A laddered row always has `next_attempt_at >= sent_at`, which the device status query uses to ignore those old rows. Cleanup deletes `DELIVERED` rows after 7 days like the other final states.

## Activity history (spec 127)

- `activity_entries` (`owner`, `owner_id`, `modules ActivityModule[]` (CHECK non-empty), `action`, `batch`, `entity_type`, `entity_id` null only for a CSV import, `actor_id` FK users `ON DELETE SET NULL`, `actor_name`, `occurred_at`, `summary jsonb`, `changes jsonb`, `search_text`) with indexes `(owner, owner_id, occurred_at DESC, id)`, `(occurred_at)`, GIN on `modules`, trigram GIN on `search_text`.
- `activity_entry_items` (`entry_id` FK `ON DELETE CASCADE`, per-item action/entity/label/amount/currency/booking date/source) indexed `(entry_id, booking_date DESC, id)`.
- Enums `ActivityModule`, `ActivityAction`, `ActivityEntityType`. Additive migration `20261127120000_activity_history`; no backfill. Retention: daily purge of rows older than `ACTIVITY_RETENTION_DAYS`; account deletion drops the USER entries, family deletion the FAMILY entries.

**Market data fallback (spec 132, migration `20261201120000_market_data_fallback`, not applied here: no database access in the session):** `market_data_usage` (PK provider+month, calls, consecutive failures, last success/error, circuit), `investment_event_fetches`, `market_data_answers`, `market_data_close_outcomes`; `QuoteSource` + `YAHOO`; `NotificationType` + `MARKET_DATA_SOURCE`, `NotificationModule` + `INVESTMENT`; event keys of `investment_income_events` and `investment_corporate_events` rewritten without the source (duplicates merged: keeps the row with suggestions, else the newest). Rollback of the keys: `source || ':' || ticker || ':' || type || ':' || date`.

## Stock brands (spec 133)

- `stock_item_brands` (`item_id` CASCADE, `name` ≤ 60, `description` ≤ 60, `is_default`, `estimated_unit_price_cents` CHECK 0..99,999,999, `archived_at`): partial unique `stock_item_brands_default_key` (one default per item) and `stock_item_brands_name_key` `(item_id, lower(name), coalesce(lower(description),''))` among active brands; trigram index on name + description for search.
- `stock_brand_barcodes` (`brand_id` CASCADE, denormalized `owner`/`owner_id`, `code`): unique `(owner, owner_id, code)`; the owner columns follow the item on an owner change (`StockDatasource.update`).
- `stock_group_dismissals` (`owner`, `owner_id`, `item_ids_hash` md5 of the sorted ids).
- `brand_id` on `stock_lots` (NOT NULL, RESTRICT, index `(item_id, brand_id)`), `stock_movements` (SET NULL), `stock_price_history` (NOT NULL, indexes `(brand_id, market_id, date desc)` and `(brand_id, date desc)` replace the item+market one), `stock_purchase_rows` (SET NULL).
- Spec 137: `stock_price_history.unit` (`StockUnit`, NOT NULL, backfilled with the item's current unit; migration `20261202120000_stock_price_history_unit`, not applied here: no database). Last price, the item price chart, brand price points and `lastPaidPrice` read only rows whose `unit` equals the item's current unit.
- Migration `20261201150000_stock_item_brands`: creates the tables, backfills one brand per item (name = old brand or "Sem marca" default, barcode, price), points lots/movements/history/rows to it, drops `stock_items.brand|barcode|estimated_unit_price_cents` and `stock_items_owner_barcode_key`, recreates the name trigram index on the description alone. Down: re-add the item columns from the default/first brand; brands beyond the first are lost.

## Investment allocation (spec 139)

`investment_assets.score` smallint NULL (CHECK 0..100 since `20261203160000_investment_score_range`). `investment_allocation_targets` (`id`, `owner`, `owner_id` (no FK), `asset_class`, `target_bp` CHECK 1..10000, unique `(owner, owner_id, asset_class)`; the sum of 10000 is checked by the use case, rows replaced in one `$transaction`). `investment_contribution_settings` (PK `(owner, owner_id)`, `max_assets` smallint CHECK 1..3 default 2, `min_block_cents` bigint CHECK ≥ 0 default 50000). Migration `20261203150000_investment_allocation`; `ActivityEntityType` gains `ALLOCATION_TARGETS` and `ALLOCATION_SETTINGS` in `20261203150100_activity_allocation_types` (separate file: a new enum value cannot be used in the same transaction). Both tables are purged with the owner's assets.

## Investment reviews (spec 141)

`investment_review_settings` (`owner`, `owner_id` unique, `enabled`, `window_months` CHECK 1..24; its row is locked `FOR UPDATE` by `ReviewDatasource.withLock` so two writers of one owner never draw the same day), `investment_assets.next_review_on|entered_agenda_on|postponed_from_on|postponed_at` (partial index `investment_assets_owner_next_review_idx`), `investment_asset_reviews` (immutable, snapshot columns, FK asset CASCADE, FK user SET NULL, name snapshot, index `(asset_id, reviewed_on desc, id desc)`). Enum values `NotificationType.INVESTMENT_REVIEW_DUE` and `ActivityEntityType.INVESTMENT_REVIEW|INVESTMENT_REVIEW_SETTINGS`. Migrations `20261203170000_investment_reviews`, `20261203170100_activity_review_types`, `20261203170200_notification_review_type` (not applied here: no database).

## Fundamental matrix (spec 142)

Enums `AnalysisGroupKind`, `AnalysisAnswer`; tables `investment_analysis_groups` (CHECK weight 1..10 for `WEIGHTED`, null for `ELIMINATORY`; partial unique `(owner, owner_id, lower(name)) WHERE archived_at IS NULL` that Prisma cannot express; index `(owner, owner_id, position)`), `investment_analysis_group_classes` (PK `(group_id, asset_class)`), `investment_analysis_questions` (index `(group_id, position)`), `investment_asset_analysis_groups` (PK `(asset_id, group_id)`, both FKs CASCADE), `investment_review_answers` (FK review CASCADE, question and group SET NULL, unique `(review_id, question_id)`, index `(question_id, review_id)`, snapshot columns) and `matrix_score|matrix_failed|matrix_answered|matrix_total` on `investment_asset_reviews` (CHECK score 0..100). `ActivityEntityType` gains `INVESTMENT_ANALYSIS_GROUP` and `INVESTMENT_ASSET_ANALYSIS_GROUPS` in their own migration.

## Travel (spec 143)

Enums `TripStatus`, `TripTravelerKind`; `ActivityModule.TRAVEL` and `ActivityEntityType.TRIP` (own migration). Tables `trips` (CHECK `end_date >= start_date` and at most 366 days, CHECK `color ~ '^#[0-9A-Fa-f]{6}$'`, index `(owner, owner_id, status, start_date, id)`, `creator_id` FK users SET NULL), `trip_destinations` (unique `(trip_id, position)`, FK CASCADE), `trip_travelers` (CHECK MEMBER needs `user_id` and no `name`, GUEST needs `name`; partial unique `(trip_id, user_id)` and `(trip_id, lower(immutable_unaccent(name))) WHERE kind = 'GUEST'`, which Prisma cannot express; `user_id` FK users SET NULL, the account purge converts the row first).

## Trip links (spec 144)

Nullable `trip_id` (FK `trips` ON DELETE SET NULL) on `financial_transactions`, `financial_installment_plans`, `financial_recurrences`, `financial_splits` and `financial_transfers` (partial indexes `WHERE trip_id IS NOT NULL`; the transaction one is `(trip_id, date DESC, id)`), CHECK `trip_id IS NULL OR stock_purchase_id IS NULL`. BEFORE INSERT triggers copy the trip of the group into new rows (`finance_inherit_trip_transaction`: plan, series, split, transfer, refunded purchase or plan; `finance_inherit_trip_occurrence` on transfers and splits of a series), so every row-writing path inherits without code. `trips_bump_finance_versions` (deferred, AFTER UPDATE of name/color/icon or DELETE) bumps `finance_owner_versions` of the trip owner and of every owner of a linked row. `ActivityAction` gains `LINK`/`UNLINK` (own migration). Migrations `20261205100000_travel_trip_links`, `20261205100100_activity_link_types`.

## Travel mode and local currency (spec 145)

Migration `20261206100000_travel_mode_and_local_currency` (not applied here: no database): `trip_travelers.travel_mode_off boolean NOT NULL DEFAULT false`; `financial_transactions.original_amount int`, `original_currency varchar(3)`, `fx_rate numeric(14,6)`, `fx_rate_source text`, `amount_estimated boolean NOT NULL DEFAULT false`; CHECKs: the four original/fx columns all null or all set, `amount_estimated = false OR original_amount IS NOT NULL`, `original_amount IS NULL OR projected = false`; partial index `financial_transactions_trip_estimated_idx (trip_id, date, id) WHERE amount_estimated`. `fx_rate_history` gets `<CUR>-BRL` rows on demand (no new table).

## Trip budgets (spec 146)

`trip_budgets` (`trip_id` PK/FK `trips` cascade, `other_amount` bigint CHECK > 0 or null) and `trip_budget_lines` (`id`, `trip_id` FK `trip_budgets` cascade, `category_id` FK `financial_categories` cascade, `amount` bigint CHECK > 0, `position`; unique `(trip_id, category_id)`, index `category_id`). `ActivityEntityType` gains `TRIP_BUDGET` in its own migration. Migrations `20261207100000_activity_trip_budget_enum` and `20261207100100_trip_budgets`.

## Trip budget in daily (spec 147)

Migration `20261208100000_trip_budget_in_daily`: `trip_budget_lines.in_daily` and `trip_budgets.other_in_daily`, both `BOOLEAN NOT NULL DEFAULT true`. Rollback: drop the two columns.

## Trip places (spec 149)

Migrations `20261209100000_travel_trip_places` (enum `TripPlacePriority`, `trip_place_categories` with partial unique indexes on `(owner, owner_id, name_key)` where active and on `(owner, owner_id, suggestion_key)`, `trip_places` with CHECKs for cost pair, notes length, rating 1-5 and visit columns, FK `category` RESTRICT, `destination` SET NULL, `trip` CASCADE) and `20261209100100_activity_trip_place_types`. A move of a personal trip to a family remaps the places' categories inside `TripDatasource.update`. Not applied in the dev database yet (no database access in the session).

## Trip itinerary (spec 150)

`trip_itinerary_days` (unique `(trip_id, date)`, city FK `SET NULL`, title <= 60) and `trip_itinerary_items` (kind enum `TripItineraryItemKind`, dense `position` per day, `time` columns, kind/time CHECKs, place FK `CASCADE`, index `(trip_id, day, position)` not unique). Migrations `20261210100000_travel_trip_itinerary` and `20261210100100_activity_trip_itinerary_types`, not applied here: no database.

## Trip bookings (spec 151)

`trip_bookings` (CHECKs: end after start, end required for LODGING/CAR_RENTAL/INSURANCE, `flight_number` only FLIGHT, places only FLIGHT/TRANSPORT/CAR_RENTAL, ACTIVITY has no end, INSURANCE has no times, total ≥ 0 with its currency), `trip_booking_travelers` (a trigger turns an emptied subset back into `all_travelers`), `trip_booking_id` on `financial_transactions|installment_plans|recurrences|splits` (FK `ON DELETE SET NULL`, CHECK `trip_booking_id IS NULL OR trip_id IS NOT NULL`, partial indexes, the BEFORE INSERT inheritance triggers copy it) and `booking_id`/`booking_event` on `trip_itinerary_items` (CHECK `kind = 'BOOKING'` ⇔ booking set, unique `(booking_id, booking_event)`). The new enum values live in their own migration (`20261211100000_travel_trip_bookings_enums`).

## Booking attachments (spec 152)

`trip_booking_attachments` (id, booking_id and trip_id with cascade, name, extension and content_type CHECKs, size_bytes, thumb_size_bytes, width/height, sha256, unique storage_key/thumb_key, position, uploaded_by `ON DELETE SET NULL`); `UNIQUE (booking_id, position) DEFERRABLE INITIALLY DEFERRED` created in SQL, index on `trip_id`. Migrations `20261212100000_travel_booking_attachments`, `20261212100100_activity_trip_booking_attachment` (enum value `TRIP_BOOKING_ATTACHMENT`); additive.

## Calendar feeds (spec 153)

`trip_calendar_feeds` (id, `trip_id` and `user_id` with cascade, `version` >= 1, `include_itinerary`, `include_trip`, `locale` CHECK `pt-BR|en-US`, `created_at`, `rotated_at`, `last_fetched_at`), unique `(trip_id, user_id)`, index `user_id`. Nothing secret is stored: the token is an HMAC of id and version. `TripDatasource.convertMembersToGuests` deletes the leaving member's links to the family's trips in the same `$transaction`. Migration `20261213100000_travel_calendar_feeds`, additive.

## Home dismissal (spec 154)

`trip_travelers.home_dismissed_at timestamptz NULL` (per MEMBER traveler, only hides the AFTER moment, cleared by a status change to `IN_PROGRESS`/`PLANNING` inside `TripDatasource.update`). No index: read with the traveler rows of the Home candidates. Migration `20261214100000_trip_traveler_home_dismissal` (the spec named `20261210100000`, but later migrations already exist), additive.

## Preparation checklist (spec 155)

Migrations `20261215100000_travel_trip_checklist` (enum `TripChecklistGroup`; `trip_checklist_items` with CHECKs `days_before 0..365` and `done_by IS NULL OR done_at IS NOT NULL`, indexes `(trip_id)` and partial `(trip_id) WHERE done_at IS NULL`, FKs: trip cascade, traveler/done_by/created_by SET NULL; `trip_checklist_templates` unique `(owner, owner_id, name_key)`, owner column without FK; `trip_checklist_template_items` unique `(template_id, position)`) and `20261215100100_activity_trip_checklist_types` (`TRIP_CHECKLIST_ITEM`, `TRIP_CHECKLIST_TEMPLATE`). The deadline is never stored. Not applied here when there is no database access.

## Packing list (spec 156)

Migrations `20261216100000_travel_trip_packing` (enum `TripPackingQuantityMode`; `trip_packing_items` with the quantity CHECK per mode, `packed_by IS NULL OR packed_at IS NOT NULL`, indexes `(trip_id, category_key)` and partial `(trip_id) WHERE packed_at IS NULL`, FKs: trip cascade, traveler SET NULL (the item becomes shared), packed_by/created_by SET NULL; `trip_packing_templates` unique `(owner, owner_id, name_key)`; `trip_packing_template_items` position 0..199 unique per template) and `20261216100100_activity_trip_packing_types`. Categories are text on the item (`category` + `category_key`), no table. `trip_packing_templates` is exempt from the owner-version trigger gate (not finance).

## Travel push reminders (spec 157)

Migrations `20261217100000_notification_travel_types` (enum values `TRAVEL_*` on `NotificationType`, `REMINDER` on `NotificationKind`, `TRAVEL` on `NotificationModule`) and `20261217100100_travel_notice_settings` (`trip_travelers.notifications_muted`, enum `TripBudgetNoticeLevel`, table `trip_budget_notice_states` PK `(trip_id, user_id)` with cascades) are not applied here: no database. Resends of a `REMINDER` stop once the `eventAt` of its item has passed (`findDueResends`).

## Travel weather (spec 158)

Migration `20261218100000_travel_trip_weather` (not applied in cloud sessions): enum `TripDestinationGeoStatus`, `geo_*` columns on `trip_destinations` (CHECK: location set for RESOLVED|AMBIGUOUS|MANUAL), global tables `weather_geocodes`, `weather_forecasts`, `weather_climate_normals`, `weather_call_days` (daily cap). The circuit and monthly counter use the existing `market_data_usage` row `OPEN_METEO` (the provider column is a plain varchar: no enum migration).

## Travel split (spec 159)

`trip_split_settings` (PK `trip_id`), `trip_split_groups` + `trip_travelers.split_group_id` (SET NULL), `trip_guest_expenses` (CHECK `currency = 'BRL'` <=> `fx_rate IS NULL`, index `(trip_id, date desc, id)`), `trip_expense_shares` (CHECK: exactly the column of `target_kind` is set, `state = 'SHARED'` <=> `mode` set; partial unique index per target column; raw FKs with CASCADE into `financial_transactions|installment_plans|recurrences|splits`, no Prisma relation) and `trip_expense_share_people` (PK `(share_id, traveler_id)`, traveler RESTRICT). Migrations `20261219100000_activity_trip_split_enum`, `20261219100100_travel_trip_split` (not applied in cloud sessions).

## Travel settlements (spec 160)

`trip_settlements` (sides as `from/to_traveler_ids` + household flags, amount in `currency` and `amount_brl`, `finance_mode`, `transaction_id` FK SET NULL, `linked_previous_category_id`); enums `TripSettlementKind`/`TripSettlementFinanceMode`; `SystemCategoryKey` + `TRIP_SETTLEMENT_IN|OUT` (seeded, excluded from totals), `TransactionExternalLock` + `TRIP_SETTLEMENT`, activity `TRIP_SETTLEMENT`. Migrations `20261220100000_activity_trip_settlement_enum`, `20261220100100_system_category_trip_settlement`, `20261220100200_external_lock_trip_settlement`, `20261220100300_travel_trip_settlements` (not applied here: no database).

## Travel savings goal (spec 161)

`trip_savings_goals` (unique `trip_id`, `follow_budget`, `target_amount` with CHECKs, `deadline`, `transfer_recurrence_id` FK SET NULL to `financial_recurrences`) and `trip_savings_goal_sources` (kind `TripSavingsSourceKind`, `account_id`/`asset_id` FK cascade, `cap_amount`, `position`; CHECK on the kind, partial unique per goal and account or asset); activity entity `TRIP_SAVINGS_GOAL`. Migrations `20261221100000_activity_trip_savings_goal_enum`, `20261221100100_travel_trip_savings_goals`. The budget delete freezes the target of a following goal and the trip update moves the deadline and cleans the sources on a move to a family, both in the same transaction.

- **Spec 162:** `trip_wallets` (trip + account, unique pair, optional `opening_rate`, cascade from trip and account) and `trip_currency_plans` (PK `trip_id`, `currency`, `target_amount`, `alert_rate`, `alert_last_sent_on`, partial index `trip_currency_plans_alert_idx`); enum values `ActivityEntityType.TRIP_CURRENCY_PLAN` and `NotificationType.TRAVEL_FX_ALERT`; migrations `20261222100000_activity_trip_currency_plan_enum`, `20261222100100_notification_travel_fx_alert`, `20261222100200_travel_trip_wallets`. A trip edit deletes a plan whose currency differs from the new trip currency (same transaction).
- **Spec 163:** `financial_transactions.iof_amount` (CHECK range and "only a confirmed row with an original amount"), `trips.closed_at`, `trip_wallets.leftover_kept_at/by`, `trip_closing_preferences` (PK `user_id`, `iof_bp` 0..2000, cascade from the user, in the account purge cascade list) and the `NotificationType` value `TRAVEL_CLOSING`; migrations `20261223100000_notification_travel_closing`, `20261223100100_finance_transaction_iof_amount`, `20261223100200_travel_trip_closing`. No backfill.
- **Spec 164:** `trips.start_date`/`end_date` become nullable, with `when_year` (2000–2100), `when_month` (1–12, only with year), `duration_days` (1–366), `estimate_mode` (`TripEstimateMode TOTAL|PER_PERSON`), `estimate_amount` (bigint 1..10,000,000,000, both estimate columns set together or both null), `notes` (varchar 1000) and the stored generated `when_sort = when_year * 100 + coalesce(when_month, 13)`; the 143 date CHECK is replaced by `(status = 'IDEA' AND dates null) OR (status <> 'IDEA' AND dates set, end >= start and <= 366 days)`; partial index `(owner, owner_id, when_sort, created_at DESC, id) WHERE status = 'IDEA'` for the Ideas list. Migration `20261224100000_travel_trip_ideas` (not applied here: no database), no backfill needed.
