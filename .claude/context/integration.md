# Frontend ↔ Backend integration

Two sibling repos (expected layout: both folders under the same parent):

| Repo                | Path (from this repo) | Stack                                      | Router                              |
| ------------------- | --------------------- | ------------------------------------------ | ----------------------------------- |
| Frontend (mobile)   | `../life-planner`     | Expo 52, React Native, TS, Clean Arch      | `../life-planner/.claude/CLAUDE.md` |
| Backend (this repo) | `.`                   | NestJS 10, Prisma/Postgres, TS, Clean Arch | `.claude/CLAUDE.md`                 |

Remotes: frontend `git@github.com:salomaoluiz/life-planner.git` (https://github.com/salomaoluiz/life-planner) · backend `git@github.com:salomaoluiz/life-planner-back.git` (https://github.com/salomaoluiz/life-planner-back). If `../life-planner` doesn't exist or isn't the right repo (`git -C ../life-planner remote -v`), ask the user before cloning it as a sibling (`git clone git@github.com:salomaoluiz/life-planner.git ../life-planner`), or read the files on GitHub instead.

Read frontend files **only** when the task needs them (don't load its whole context). Never modify the frontend repo unless the user asks; instead report what must change there.

## Status

**Supabase is the legacy backend; the frontend is being migrated to this backend.** Features should be built here, and the frontend moves module by module by swapping its Supabase datasource for an API datasource (domain/use cases/UI unchanged). Until a module is migrated it keeps working on Supabase, so keep the contract compatible with the frontend's existing entities/enums, and port the rules Supabase enforced (RLS, triggers) into use cases.

The frontend currently talks to **Supabase** directly (auth with Google Sign-In, tables with RLS/triggers — `../life-planner/docs/database/`, `../life-planner/docs/ai/modules/*.md`). This backend is the new API that is being built to take over that data/auth; today only auth + user are exposed. The frontend has **not** been switched to it yet — treat any frontend consumption as planned unless you see `@infrastructure/fetcher`/datasources pointing at this API.

## Domain concept mapping

| Concept                             | Frontend (`src/domain/entities`)                   | Backend (`src/modules`)                                        | Backend state                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------- | -------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User / auth                         | `user`, `auth` (Supabase + Google)                 | `user` + `api/auth/v1`, `api/user/v1` (email/password + JWT)   | implemented                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Family                              | `family`                                           | `family` (`FamilyEntity`)                                      | implemented (`/api/v1/families`; `family_name` → `name`, + `createdAt/updatedAt`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Family member                       | `familyMember`                                     | `family` (`FamilyMemberEntity`)                                | implemented (`/api/v1/families/:id/members`, `/family-members/:id`, `/family-invites/:token`; `join_date → joinedAt`, role/status derived, token generated server-side and stored hashed)                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Finance                             | `financial` (accounts, categories, transactions)   | `finance` (`TransactionEntity`, `CategoryEntity`)              | accounts implemented (`/api/v1/finance/accounts`, money = integer cents); implemented (`/api/v1/finance/{accounts,categories,transactions}`). Money is integer cents (BRL implied, no currency field); transaction `date` is a calendar date; the transaction response embeds `category`/`account` summaries instead of a stored category name                                                                                                                                                                                                                                                                                                    |
| Stock (storage)                     | `stock`                                            | `stock` (`StockEntity`)                                        | implemented (`/api/v1/stock/*`, spec 116: lots + immutable movements, decimal kg/L, categories/locations per owner, suggestions; ownership resolved in the API service via the family module; family delete blocked with 409 while it owns items)                                                                                                                                                                                                                                                                                                                                                                                                 |
| Investments                         | `investment` (spec 102)                            | `investment` (`AssetEntity`, `OperationEntity`)                | implemented (`/api/v1/investments/*`; decimal strings for quantity and unit price, integer cents elsewhere; enums `InvestmentAssetClass`, `InvestmentOperationType`, `InvestmentFeeKind`, `InvestmentAssetStatus`, `InvestmentValuationSource`; spec 104 adds `QuoteMarket`, `QuoteSource`, quotes/price history/search/refresh routes and `fxRate` on operations; spec 105 adds the enums `InvestmentFixedIncomeProduct`, `InvestmentFixedIncomeLiquidity`, `InvestmentFixedIncomeRateMode`, `InvestmentFixedIncomeRedemptionKind`, fee kinds `INCOME_TAX`/`IOF`, the `fixedIncome` object on assets and the `/investments/fixed-income` routes) |
| Investment income (spec 107)        | `investment` (income, suggestions)                 | `investment` (`IncomeEntity`, `IncomeSuggestionEntity`)        | implemented (`/api/v1/investments/{incomes,income-suggestions}`, `assets/:id/income-defaults`; finance rows carry `externalLock: "INVESTMENT"`, `PATCH`/`DELETE` answer `422 EXTERNALLY_LOCKED`, `GET /finance/transactions/:id` adds `investment: { assetId, incomeId }`; decimals as strings, money in integer cents)                                                                                                                                                                                                                                                                                                                           |
| Corporate events (spec 108)         | `investment` (events, suggestions, fraction sales) | `investment` (`CorporateEventEntity`, `EventSuggestionEntity`) | implemented (`POST /investments/assets/:id/operations` takes `SPLIT\|REVERSE_SPLIT\|BONUS`, `POST /investments/operations/:id/fraction-sale`, `/investments/event-suggestions[/:id/approve\|reject]`; operations of type event omit the buy and sell fields and carry `quantityBefore/After`, `averagePriceBefore/After`, `fractionQuantity`, `fractionCost`; positions carry `pendingFractions`; ratios and prices as decimal strings, money in integer cents; providers' adjusted closes are not corrected after an event, see spec 108 section 14)                                                                                             |
| Asset conversion (spec 112)         | `investment` (conversions)                         | `investment` (`InvestmentConversion`)                          | implemented (`POST /investments/assets/:id/conversions`, `GET                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | PATCH | DELETE /investments/conversions/:id`; asset items carry `convertedTo`/`convertedFrom`; operations of type `CONVERSION_OUT`/`CONVERSION_IN`carry`conversionCost`, `conversion {..}`, `fractionQuantity/fractionCost`; `422 CONVERSION_CHAIN_LOCKED`, `422 USE_CONVERSION_ROUTE`; ratios and prices as decimal strings, money in integer cents) |
| Market indexes (spec 113)           | `investment` (market indexes)                      | none (global market data)                                      | implemented (`GET /investments/market-indexes[/:index/history]`, `POST /investments/market-indexes/refresh`; `rate` payloads of the fixed income routes lose `indexRate`, `fixedIncome` gains `indexMissing`/`needsReview` and null totals while no index is stored — frontend ships in the same release)                                                                                                                                                                                                                                                                                                                                         |
| Home investments summary (spec 109) | `investment` (summary read)                        | none (read model)                                              | implemented (`GET /api/v1/investments/summary?ownerId=..&today=`: `currentValueCents`, `investedCents`, `resultCents`, `resultBasisPoints`, `quotes { asOf, stale, manualCount, withoutPrice }`, `income { month, totalCents, count, pendingSuggestions }`, `nextMaturity`; BRL cents, `403` for an owner the caller cannot read; the frontend consumes it through `home.getInvestmentsSummaryUseCase`)                                                                                                                                                                                                                                           |
| Ownership                           | `OwnerType` `USER` \| `FAMILY` + `ownerId`         | `OwnerType` / `OwnerEntity` (`@shared/domain`)                 | shared enum, same values                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Keep enum **values** identical across repos (`USER`, `FAMILY`, `EXPENSE`, `INCOME`, …). Ids are UUID strings. Field names in JSON are camelCase on the API (`photoUrl`); DB columns are snake_case.

## Auth contract

- Login/signup with email: `POST /api/v1/auth/login/email` (body `{ email, password, deviceName? }`) → `{ token, refreshToken, refreshTokenExpiresIn }`; `POST /api/v1/auth/signup/email`. The token is a JWT with payload `{ user: { id } }`, lifetime `JWT_EXPIRES_IN` seconds (recommended `3600`). **Sessions (spec 027):** login creates a `user_sessions` row and returns an opaque refresh token (only its SHA-256 is stored). `POST /api/v1/auth/refresh { refreshToken }` → 200 new `{ token, refreshToken, refreshTokenExpiresIn }`; the refresh token rotates on every use, the session lives while it is used at least once every `SESSION_IDLE_TTL_SECONDS` (default 172800, sliding, no absolute limit); the previous token is accepted once more if the current one was never presented (lost response), a token two generations back means a copy: the session is deleted. Every failure is `401 "Invalid or expired session"`. `POST /api/v1/auth/logout { refreshToken }` → 204 always (idempotent). Idle sessions of any user are purged on every login/refresh. Old clients ignore the new login fields. The app signs up with email/password, then logs in; email is normalized (trim + lowercase) server-side. Web builds need `CORS_ORIGINS` to include the app origin.
- All other endpoints: `Authorization: Bearer <token>`; 401 when missing/invalid/expired **or when the token's user no longer exists** (account deleted, spec 024: the `JwtAuthGuard` does one primary-key lookup per request).
- Credit cards (spec 026): `/api/v1/finance/credit-cards` (CRUD + `/overview`), money in integer cents, `InvoiceStatus` `OPEN|CLOSED|PAID`, dates `YYYY-MM-DD`, reference month `YYYY-MM`; list/overview use repeated `?ownerId=`. Cards have their own owner (USER/FAMILY) and no account link.
- `GET /api/v1/user/me` returns `{ id, name, email, photoUrl?, families: [{ id, name, status }] }` (spec 074): the frontend builds its owners (personal + families) from this one call and no longer calls `GET /families` for them.
- `DELETE /api/v1/user/me` with `{ email }` permanently deletes the account, its USER-owned finance/stock records, the families it owns (with their FAMILY-owned records, for every member), its memberships and pending invites to its email. `204`; 422 `Email does not match`; irreversible. The frontend clears its session after a 204.
- Google Sign-In was dropped: the app uses email/password only (spec 002); there is no Google endpoint and none is planned.

## Cross-repo change checklist

When a backend change touches the contract (route, method, payload field, status code, error shape, enum value, id format, auth):

1. Update the endpoint table in `.claude/context/api.md` (and Swagger DTOs).
2. Tell the user which frontend files are affected: entity/enums (`../life-planner/src/domain`), model `fromJSON/toJSON` (`src/data/models`), datasource (`src/data/datasource`), DTO/use case, and `docs/ai/modules/<module>.md`.
3. Prefer additive, backward-compatible changes (new optional fields, new endpoints) while the frontend still uses Supabase.
4. If both repos are being changed in one task, do the backend first, then list/perform frontend updates as agreed with the user. Commit each repo separately.

When a **frontend** change needs new data/behavior, check here first for an existing endpoint, then follow `new-feature-slice`.

## Contract changes and the E2E suite

A contract change is checked by `yarn e2e`, which exercises the real app (Maestro flows in `../life-planner/e2e`) against this API. A failing flow after an intended contract change means the frontend slice is needed: stop and tell the owner (rules 10 and 14).

## Local dev

Backend: `yarn install`, `.env` with `DB_*`, `JWT_SECRET`, `PORT`; `yarn prisma generate`, `yarn start:dev` → `http://localhost:3000/api`, Swagger `http://localhost:3000/swagger` (docker-compose maps `1009:3000`). The mobile app must reach the host by LAN IP (not `localhost`) on a device/emulator. Any frontend base-URL setting belongs in its `.env` as an `EXPO_PUBLIC_*` placeholder in `.env.example` — never a real URL or secret in tracked files.

## Families (spec 003)

The frontend must stop creating the owner's member itself (the API does it atomically on `POST /api/v1/families`) and map `409` on delete to `FamilyHasRecords`. See `../life-planner/docs/superpowers/plans/2026-10-04-family-api-datasource.md`.

## Account balance from transactions (spec 028)

Contract changes: account create takes `initialBalance` (the old `balance` → `400`); account output has `initialBalance`, `balance` (current) and `projectedBalance` (end of month) and never `ledgerBalance`; `GET /accounts?today=YYYY-MM-DD`; `POST /accounts/:id/balance-adjustment?today=`; `PATCH /accounts/:id` is strict (`balance`/`initialBalance` → `400`); transaction `category` gains `systemKey` and `excludeFromTotals`; new 422 codes (`Account is archived`, `System category is reserved`, `Balance adjustments cannot be edited`, `System categories cannot be changed`). The frontend must send its local date as `today`.

### Spec 029 contract (frontend)

Transactions may have `accountId = null` and `account = null` (card purchases; the default list never returns them). New invoice endpoints and overview fields are listed in `api.md`. Errors: 422 `Invoice is paid`, 422 `Credit card is archived`, 422 `Use the invoice to change this payment`, 409 `Invoice already paid`, 409 `Credit card has transactions`. The frontend implements it in the same-numbered spec.

### Spec 030 contract (frontend)

New `/finance/installment-plans` endpoints and the `scope` field of `PATCH /transactions/:id` are in `api.md`. Transactions and invoice purchases carry `installmentPlanId`, `installmentNumber`, `installmentCount` (null outside a plan). Errors by message on 422: `Invoice is paid`, `Credit card is archived`, `An installment is in a paid invoice`, `Edit the installment plan instead`, `Delete the installment plan`. The frontend implements it in the same-numbered spec.

## Card credits (spec 032)

Invoice payloads gain `net, carryIn, total, amountDue, earlyPaid` and the detail gains `credits`; `amount` still means what is due, so spec 029/030 clients keep working. The month summary must add `earlyPaid` to `amount` (frontend `getMonthSummaryUseCase`). New endpoints: prepayment (`/installment-plans/:id/prepayment[-preview]`), refunds and early payments (`/credit-cards/:id/refunds|early-payments`), see `api.md`. New enum values `SystemCategoryKey.INSTALLMENT_PREPAYMENT_DISCOUNT | CARD_REFUND | CARD_EARLY_PAYMENT`; a card can now hold `INCOME` rows of those categories only.

Spec 033 contract: transactions gain `paid: boolean` (optional on create/update input, always present on output). The meaning of account `balance` / `projectedBalance` changed (paid rows only); ship backend and app together. Unpaid rows do not move the ledger; ledger writes go through `toLedgerEntry`/`ledgerDeltas`, which read `paid`.

## Recurring transactions (spec 034)

New contract (additive): `/finance/recurrences/*` and the `recurrenceId`/`occurrenceNumber`/`occurrenceCount`/`recurrenceFrequency` fields on transactions (see `api.md`).

CSV import card credits (spec 048, additive): import rows gain `invoiceMonth` (`YYYY-MM`) and `paidFromAccountId`; `categoryId` may be `CARD_REFUND`, `INSTALLMENT_PREPAYMENT_DISCOUNT`, `CARD_EARLY_PAYMENT` or `INVOICE_PAYMENT`; error lines may carry `params`; the dry run also answers `invoices: [{ creditCardId, invoiceMonth, amountDue, paid }]`; `CARD_CREDIT_NOT_SUPPORTED` is gone. Imported discounts (no prepayment) are edited and deleted through the refund endpoints. An app without this spec keeps working: real occurrences are normal transactions, but editing or deleting one without `scope` answers 422, so old builds cannot break a series by accident. The app sends `scope` on `PATCH`/`DELETE /transactions/:id` for recurring rows and uses `/recurrences/*` for the other scopes; the future-month list merges `GET /recurrences/projections` (client local `today`).

Spec 103 (additive): `currency` query (default `BRL`) on `GET /finance/month`, `/finance/transactions` and `/finance/accounts/daily-balances`; `summary.currency` is `BRL|USD|EUR`. Deploy the API first; an older app sends no `currency` and keeps getting BRL.

Spec 035 (additive): `GET /finance/accounts/daily-balances` and `paymentAccountId` / `paymentAccount` on cards. The app shows the end-of-day balance in every day header of the transactions list and prefills the invoice payment account from the card link.

Spec 038 (categories for all scopes): `POST /finance/categories` accepts `owner: "ALL"` (omit `ownerId`); `PATCH` accepts `scope: "ALL"` (a single-scope main category becomes All with its subtree; no way back). Category output gains `scope: "PERSONAL" | "FAMILY" | "ALL"` and `scopes: [{ owner, ownerId }]` limited to the scopes the caller can access; for `ALL`, `owner/ownerId` is the first visible scope (Personal first). `GET /finance/categories` returns each All category once. A child of an All category is All with the parent's scopes (mixing → `400`); delete is `409` while any scope uses it. Membership: the family create/accept flows add the family to the creator's All categories, a leave/removal and the account deletion give the family its own copy (`DetachCategoryCreatorFromFamilyUseCase`), the family delete removes its scope rows. The frontend must accept `ALL` and the new fields.

Spec 043 (tags): new `/finance/tags` CRUD (see `api.md`); `tags: string[]` on the write bodies of transactions, installment plans and recurrences and `tags: [{ id, name }]` on their responses (older apps ignore it). Membership flows reuse the category hook points through `AddFamilyToTagScopesUseCase`, `DetachTagCreatorFromFamilyUseCase` and `RemoveFamilyFromTagScopesUseCase`.

Spec 041 (archive categories): category output gains `status: "ACTIVE" | "ARCHIVED"` (archived ones are still listed; the app filters). `PATCH /finance/categories/:id` accepts `status`; archiving also archives the whole subtree, reactivating reactivates it, in one transaction. Archiving answers `409 { statusCode, message: "Category has pending items", blockers: { recurrences: [{ id, description, categoryId, nextOccurrenceDate }], installmentPlans: [{ id, description, categoryId, remainingInstallments, lastInvoiceMonth }] }, hiddenCount? }` while an ACTIVE recurrence or a plan with installments after the card's current invoice month uses the category or a descendant (`hiddenCount` counts items of scopes the caller cannot see). New 422s: `Category is archived` (create transaction/recurrence/plan, or an update that changes to an archived category; keeping the current archived category is accepted), `Parent category is archived` (create a child, move under it, reactivate a child), `System categories cannot be archived`. The frontend must read `status` and handle the 409 body.

## Currency per resource (spec 040)

Additive contract: every account, card, transaction, recurrence, projection, installment plan and invoice response gains `currency` (`BRL | USD | EUR`, default `BRL`). The frontend reads it (falling back to `BRL` for an older API) and formats each amount with it; the language only selects the number format. Create requests may send `currency`; the shipped forms never do. PATCH of accounts/cards rejects it (400). Frontend types: `CurrencyCode` in `src/domain/entities/financial/Currency.ts`.

Spec 042 (archive families): `FamilyOutput` gains `status: "ACTIVE" | "ARCHIVED"` (`families.status`, reusing `AccountStatus`). `PATCH /families/:id` accepts `{ status }` (owner only, never together with `name`). Archiving is refused with `409 "Family has pending items"` and a `blockers` body (`recurrences[{id,description,nextOccurrenceDate}]`, `installmentPlans[{id,description,remainingInstallments}]`, `invoices[{creditCardId,creditCardName,month,amountDue}]`, `unpaidTransactions[{id,description,date,value}]`, `pendingInvites[{id,email}]`) plus `counts` per kind (lists are capped at 20). While archived, every write whose owner is the family answers `422 "Family is archived"` (finance, stock, invites, owner removing members, rename); reads, reactivate, delete (existing guards), a member leaving and the account-deletion purge still work. List endpoints without an explicit `ownerId` skip archived families; an explicit `ownerId` returns their data. The frontend must read `status`, handle the 409 body and the 422 message, and build pickers/filters from active families only.

Transaction filters (spec 045, additive): the app filters the Transactions screen through new optional query params on `GET /finance/transactions`, `GET /finance/credit-cards/invoices` (also `from`/`to` instead of `month`, with `filteredTotal`/`matchedCount`/`purchaseCount` per invoice) and `GET /finance/recurrences/projections` (see `api.md`). An app without the spec keeps the same responses.

Finance dashboard (spec 046, additive): the Overview screen reads `GET /finance/dashboard/summary`, `/balance-series` and `/totals` (see `api.md`). New endpoints only; nothing existing changes.

Transactions CSV (spec 047, additive): `GET /finance/transactions/export` and `/export/count`, and `POST /finance/transactions/import` (dry run + all-or-nothing commit; a 422 answers `{ errors: [{ line, code, message }] }`). New endpoints only; nothing existing changes (see `api.md`).

Archived accounts and cards on the dashboard (spec 052, additive): account and card responses gain `archivedAt: string | null` (ISO; null while active). The `/finance/dashboard/summary|balance-series|totals` shapes are unchanged but the counting rule is: archived accounts are left out of the balance tile and the whole balance series (owner decision; replaces "counts while it holds a balance") and a transaction counts only if its date is before the archive day of its account (card rows: of its card). Reactivating restores everything; nothing else (Accounts screen, transactions list, daily balances) changes. No frontend change is required.

Dashboard periods into the future (spec 053, additive): `/finance/dashboard/summary|balance-series|totals` accept a `to` up to the last day of the month 24 months after the current one (was: end of the current month; still `from ≤ to` and at most 2 years), so every older request stays valid. Everything dated after today counts as `projected`, including the 034 recurrence occurrences after the end of the current month (they follow the 045 filters; `paid=true` drops them). `balance-series` plans every future month from the 035 daily balances (`MAX_BALANCE_MONTHS_AHEAD` 12 → 24). `summary.balance` gains `projectedEnd: number | null` (integer cents: the planned balance of the last day when it is after today, else `null`). No migration.

## App and API versions (spec 056)

`GET /api/v1/version` (public) returns the API build info plus the latest GitHub releases of both repos, already parsed into `sections` (`ADDED|CHANGED|FIXED|REMOVED|SECURITY`). The app shows both versions in Settings and the Versions modal (`life-planner` `@infrastructure/appInfo`, `version` use case). `environment` is `PRODUCTION|STAGING|DEVELOPMENT`. Local runs leave `VERSION_REPO_*` unset, so `latest` is `null` and the app shows "Sem verificação".

Spec 058 (subtree appearance + icon catalog, additive): `PATCH /finance/categories/:id/appearance` takes the usual PATCH fields plus `descendants: [{ id, icon?, iconColor? }]` (1-500, at least one of icon/iconColor each) and answers 200 with the edited category followed by the descendants; a descendant outside the subtree of `:id`, the edited id itself or a duplicate id is `422` and nothing is written (colors are computed by the app, the API only checks membership and formats). `GET /finance/category-icons?q=&limit=` (limit 1-200, default 60, otherwise `400`) answers `{ items: [{ name, labelPt, labelEn, group, common }] }`; without `q` it returns the whole catalog ordered by group and `sort`. The catalog lives in `category_icons` (prisma/data/category-icons.json is its source; the app bundles the names for its glyph test).

## Transaction notes (spec 059)

Additive. `notes: string | null` (trimmed, 1-1000 characters; `null` or empty clears it, absent leaves it on PATCH) on `POST|PATCH /finance/transactions`, `/installment-plans` and `/recurrences`, on `POST /recurrences/:id/occurrences/:number` (materialize) and the recurrence split; every response and every `/recurrences/projections` item carries it. A plan or series note is copied to its installments / occurrences and edited through the existing scopes (ALL / THIS_AND_NEXT / ONLY_THIS). System rows (balance adjustment, invoice payment, card refund, early payment, prepayment discount) always return `notes: null` and their endpoints refuse the field (`400`, strict schemas). In a paid invoice only description, category and notes can change.

Search: `q` (still max 100) matches the description, the notes, the name of the row's category **or any ancestor** and, when it reads as a number (`R$`, currency code, spaces, `+`/`-` ignored; `1.234,56`, `1234.56`, `38,7`, `38`), the amount: `38` matches 38,00-38,99, `38,7` 38,70-38,79, `38,70` exactly. Applies to `/transactions`, `/credit-cards/invoices`, `/recurrences/projections` and the dashboard totals (`ResolveSearchCategoryIdsUseCase` resolves the category ids once; the pure `TransactionSearch` service decides per row).

CSV: export gains a last column `Notes` / `Notas` (RFC 4180 quoting keeps line breaks); import rows accept an optional `notes`, over 1000 characters is `NOTES_TOO_LONG` and a note on a refund / prepayment discount / early payment / invoice payment row is `NOTES_NOT_ALLOWED` ("Notes are only allowed on normal transactions"). The duplicate check ignores notes.

Upcoming items (spec 062, additive): `GET /finance/upcoming?ownerId=…&today=YYYY-MM-DD&days=7&limit=5` (`ownerId` required, `days` 1-31, `limit` 1-20) returns `{ overdue, next, nextTotal, overdueTotals: { expenseCents, incomeCents } }`. Items are `{ kind: TRANSACTION | INVOICE | PROJECTION, id, date, description, type, valueCents, currency, owner, ownerId, categoryId, accountId, creditCardId, invoiceMonth, purchaseCount, recurrenceId, occurrenceNumber }`. Overdue (date before `today`, no limit, oldest first) and next (`today` to `today + days`, date ascending, cut to `limit`, `nextTotal` counts before the cut) come from unpaid account rows, unpaid card invoices with something due (one item per card and month, `valueCents` = amount due) and account recurrence projections. Owner ids the caller cannot read are dropped like in the other finance lists (empty result, no 403). Due recurrences are materialized first.

Breaking (spec 078): `GET /finance/transactions` returns `{ items, nextCursor }` and requires a period (`from`+`to`, or `source=CARD` + `invoiceMonth`); the app loads every page of its window. The CSV export stays unbounded.

Breaking (spec 079): transaction responses are lean. List `{ items, nextCursor, lookups }`; by id, `POST` and `PATCH` `{ item, lookups }`. An item has ids only (`accountId?`, `creditCardId?`, `categoryId`, `tagIds?`), omits null/empty fields and has no `createdAt`/`updatedAt`; `lookups` = `{ categories, accounts, creditCards, tags }` keyed by id, only the entities the returned rows reference. The app joins them in `TransactionModel.fromLeanJSON`. The recurrence endpoints (`/finance/recurrences/*`) keep the nested row shape.

## Transaction by id (spec 077)

Additive: `GET /api/v1/finance/transactions/:id` (see `api.md`). The app opens a row that is not in a loaded month (Home upcoming, invoice, installment edit) with it instead of reading a list. Deploy the backend first.

## Month endpoint (spec 080)

The transactions screen reads `GET /finance/month` (see `api.md`) instead of the five separate month requests; the separate endpoints stay for the filtered period views, Home and the forms. Deploy the backend first (additive).

Spec 101 contract: account output gains `type` (always present); `POST`/`PATCH /accounts` take an optional `type` (additive, old apps ignore it and new accounts default to `CHECKING`). Migration `20261109000300_account_types`.

Spec 094 contract: account output gains `isFavorite: boolean` (per requesting user); `POST`/`PATCH /accounts` take an optional `isFavorite` (additive, old apps ignore it). New table `financial_account_favorites` (migration `20261105000200_financial_account_favorites`).

Spec 095 contract: additive and optional `invoiceMonth` (`POST`/`PATCH /finance/transactions`) and `firstInvoiceMonth` (`POST`/`PATCH /finance/installment-plans`), `YYYY-MM`, previous/computed/next invoice of the date; new `422` messages `Invoice is not available for this date` and `Recurring transactions follow the date` (`Invoice is paid` already existed). Old apps send nothing and get today's behaviour. No migration.

Spec 096 contract: additive. New optional `projected` on `POST /finance/transactions` and `POST /finance/recurrences`; new `POST /finance/transactions/:id/confirm`; invoices gain `projectedAmount|Count|Total`; the cards overview gains `projectedUsed`; rows carry `projected`; `GET /transactions` takes `projected`; paying an invoice with projected rows answers `409` with `projected[]` (the only behavioural break for old apps, and only once the new app created projected rows). Migration `20261105000300_projected_card_purchases` (defaults; existing rows are effective).

Spec 098 contract: additive. New `POST|GET|PATCH|DELETE /finance/transfers[/:id]` (`{ item, rows, lookups }`, `scope` on PATCH and `?scope=` on DELETE for series occurrences, `recurrence` on POST); transaction items may carry `transferId` and lookups `transfers` (`{ fromAccountId?, toAccountId?, amountOut?, amountIn?, currencyOut, currencyIn, dateOut, dateIn, feeTransactionId?, recurrenceId?, counterpartHidden? }`); `GET /transactions` takes `kind=TRANSFER`; projections carry `transferSide` (`OUT|IN`) and `amountPending`; CSV export gains a last `Transfer ID` column and import rows take `transferId` (dry run answers `transfers`). Errors (422): `TRANSFER_SAME_ACCOUNT`, `TRANSFER_ACCOUNT_ARCHIVED`, `TRANSFER_AMOUNT_MISMATCH`, `TRANSFER_AMOUNT_IN_REQUIRED`, `TRANSFER_DATE_IN_BEFORE_OUT`, `TRANSFER_ROW_USE_TRANSFER`; import adds `TRANSFER_INCOMPLETE`. Behavioural change for old apps: they cannot edit or delete a transfer row through `/transactions/:id` (422). Migrations `20261109000100_transfer_system_keys` and `20261109000200_transfers_between_accounts`.

Investments overview (spec 110, additive): new `GET /api/v1/investments/dashboard` (see `api.md`) read by the frontend `Investment/Overview` screen through `getInvestmentsDashboardUseCase`. No migration and no existing response changes; deploy the API first.

Recurrence interval (spec 114, **breaking contract**): `frequency`/`recurrenceFrequency` change from an enum string to `{ unit, interval }` in recurrences, splits, transfers and transactions. Backend and frontend PRs ship together; older app builds fail to create or read series until updated (owner decision, no compatibility layer).

## Income series (spec 115)

Contract additions for the frontend: the `income-series` routes and the `scope`/`withFinance` fields described in `api.md`; `Income` gains `withFinance`, `seriesId`, `occurrenceNumber`; finance projection items gain optional `investmentIncomeSeriesId` and `assetId`. Errors `NO_POSITION_AT_START` (with `details.firstBuyDate`) and `TOO_MANY_OCCURRENCES` (with `details { count, max }`) travel as `{ code, message, details }`.

Spec 116 (stock item base, **breaking**): an item no longer has `quantity`, `purchaseDate`, `openingDate` or `expirationDate` (they move to `lots`, returned by `GET /stock/items/:id`; the list is lean and carries `quantity`, `nearestExpiration`, `expirationStatus`, `needsRestock`, `restockQuantity`, `category`, `location`). Units are `unit|kilogram|liter` (no `gram`/`milliliter`), quantities are JSON numbers in the item unit (kg/L up to 3 decimals), every date is `YYYY-MM-DD`. Item writes take `categoryId`, `locationId`, `minQuantity`, `idealQuantity`, `openedShelfLifeDays`, `warnDaysClosed`, `warnDaysOpened`, `stockOnly`; quantity changes only through `POST /stock/items/:id/movements`. New resources: `/stock/categories`, `/stock/locations` (trees/lists per owner, archive, `409 { itemCount }` on delete) and `/stock/items/suggestions`. Backend and frontend must ship together.
Spec 117 (stock quick movement, additive): see the `stock` rows of `api.md`. New optional fields (`gestureId`, `expiredLots`, `target`, `quickStep`, `Idempotency-Key`), new items fields (`quickStep`, `hasExpiredLot`), `POST /stock/movements/undo`, `POST /stock/movements/:gestureId/expiration`, `GET /stock/items/frequent`, `GET /stock/locations/:id`; the frontend queue sends one `Idempotency-Key` per gesture and treats 404/409/422 of a queued entry as dropped.
Spec 125 (stock catalog, **breaking**): `GET /stock/locations` is a tree like categories (`children`, `parentId`, `color`, `icon`, `owner`, `ownerId`); categories and locations carry `color` and `icon` (required on create); both lists accept no `owner`/`ownerId` (every readable owner) and `itemCount` counts the subtree; `DELETE …/:id?moveTo=<id>|none` moves the items and deletes in one transaction (`409 { itemCount }` without `moveTo`, `422 INVALID_MOVE_TARGET`); `PATCH` takes `applyToChildren`/`childColors`; suggestions take `keys`. Item views carry `location.parentId/path`. Backend 7.0.0 and frontend 4.0.0 ship together.
Spec 118 (stock shopping lists, additive): see the `stock` rows of `api.md`. New resource `/stock/shopping-lists` (lists, rows, `restock-summary`), new item fields (`shoppingListId`, `effectiveShoppingListId`, `estimatedUnitPriceCents`) and `shoppingList` in the owner-change preview. Money is integer minor units in the list currency (`priceSource` `MANUAL`/`NONE` until spec 120 adds the history sources); the row `origin` (`AUTO`/`AUTO_EDITED`/`MANUAL`) drives the badges; the undo of a removal is `POST rows` with `restore: true` and the previous `origin`. Stock reads still carry no ETag.

Spec 119 contract for the app: see `api.md` (Split transactions). CSV has a last `Split group`/`Grupo` column (`G1`, `G2`...) and import rows take `splitGroup`; the adjustment row uses the label "Desconto/ajuste" with a signed amount.

## Stock shopping mode (spec 120)

New contract in `api.md` ("Stock shopping mode and closing"): purchase ids are generated by the client, writes carry an `Idempotency-Key`, the app subscribes to the SSE stream of a list while the shopping mode is open, and finance splits/transactions of a purchase come back with `stockPurchaseId` (read-only: 422 codes).
Spec 121 (stock barcode and AI suggestions, additive): new routes `GET /stock/barcodes/:code`, `POST /stock/item-suggestions`, `GET /stock/item-suggestions/usage`, `POST /stock/purchases/:id/rows/by-code`; item create/update now normalize `barcode` and answer `409 { code: 'BARCODE_IN_USE', itemId, description }` (same owner) or `422 { code: 'BARCODE_INVALID' }`; `PUT /stock/purchases/:id/rows/:rowId` accepts `barcode`. The frontend shows the suggestion `notice` and `usage`, and the 409 hint with "open item". AI is off without `LLM_API_KEY` (Open Food Facts only).

Spec 123 (stock forecast and waste, additive): item and list responses gain the forecast, leftover, prices and schedule fields listed in `api.md`; new routes `GET /stock/items/:id/consumption-weeks`, `POST|DELETE /stock/lots/:id/leftover-dismissal`, `GET /stock/waste`; the shopping list row origin gains `FORECAST` (a client that does not know it must show it as "Automático"; ship the frontend with or before this API). `POST /stock/items/:id/movements` ENTRY takes an optional `unitPriceCents` + `currency`; DISCARD movements return their recorded value. A read that returns items may recompute stale forecasts (a write) once per owner and day, so the first read of a day answers 200 and later ones 304.

## Notifications (spec 124)

New contract under `/api/v1/notifications` (see `api.md`). Enums UPPER_CASE, same values in both repos: types `STOCK_EXPIRING`, `STOCK_OPENED_EXPIRING`, `FINANCE_BILL_DUE`, `FINANCE_INVOICE_DUE`; kinds `SUMMARY`, `URGENT`; states `DUE_TODAY`, `OVERDUE`, `UPCOMING`; providers `EXPO`, `WEB_PUSH`; platforms `IOS`, `ANDROID`, `WEB`. The frontend registers its device after the OS permission (`POST devices`), sends `X-Device-Id` on notification calls, calls `PATCH devices/:id/seen` (time zone and locale) at most hourly and `DELETE devices/:id` before logout. Items carry a `route` the app opens (mapped to its own screens) and a display snapshot (amounts only in the center, never in the push body). Push payload `data: { notificationId, route }`.

**Spec 131 (additive):** public `POST /notifications/deliveries/ack`; Web Push payload `data` adds `deliveryId` and `ackToken`; `GET /notifications/devices` adds `hasDeliveries`, `lastDeliveredAt`, `unconfirmedSince` for `WEB_PUSH` devices. `DELIVERED` never reaches the app. The web service worker confirms each push and the app resends nothing. Deploy backend first, then the frontend; new env `NOTIFICATION_ACK_SECRET`.

## Activity history (spec 127)

New contract `GET /api/v1/activity` and `GET /api/v1/activity/:id/items` (see `api.md`). Enums identical in the frontend: `ActivityModule`, `ActivityAction` (+ filter value `BATCH`), `ActivityEntityType`. Existing write routes keep their responses; the CSV import now sends its response after commit (same status and body).

## Description dictionary (spec 129)

- New route `GET /api/v1/finance/transactions/description-dictionary` (additive). The app stores the payload per user and revalidates with `If-None-Match`; a `version` other than `1` makes the app discard its stored copy. See `api.md`.

Splits on card invoices (spec 130, additive): each invoice detail carries `purchaseCount` (a split counts once), split parts of `purchases` carry `splitId`, `splitPosition` and `descriptionInherited: true` (when the part uses the split description), and `splits` maps `splitId` to `{ description, date, total (positive cents), partCount, matchedCount, matchedTotal, stockPurchaseId? }`; `matched*` count the parts returned under the request filters. `splits` is omitted when the invoice has no part.

**Spec 132 (additive):** `GET /api/v1/investments/data-sources`, `POST /api/v1/investments/data-sources/:provider/test`, asset `quote.fetchedAt`, notification `types.MARKET_DATA_SOURCE` and snapshot fields `reason/percent/count/resetsOn`. Quote search B3 now answers from brapi's single `/quote/list` call (Yahoo/Finnhub as fallback) and the item still carries `assetClass`.

## Spec 133 (stock brands, breaking)

Front and back ship together: the item payload loses `brand`/`barcode`/`estimatedUnitPriceCents` and gains `brands`/`nextLot`; lots and movements carry `brandId`; ENTRY movements and purchase closing take a brand; the barcode lookup returns `{ brandId, item }`; new routes for brands, prices per brand, group suggestions, merge and split (see `api.md`). Old clients keep working only for single-brand items and for queued entries with an Idempotency-Key until `LEGACY_BRANDLESS_ENTRY_UNTIL` (2027-01-31).

Fix-6: a `400` caused by request validation carries `details: [{ field, code, message }]` next to `message` (field path and Zod code/message only, never the received value); other 400s are unchanged. `POST /investments/income-suggestions/:id/approve` accepts `withFinance` like create.

Spec 135: `rows` of a stock purchase (view, close preview, SSE) are ordered newest `checkedAt` first (`checkedAt` = last entry into the cart); shape unchanged.

Notice center cap (perf): `GET /notifications` carries at most 50 `items` per notice (`NOTICE_ITEMS_LIMIT`, ordered by `position`, read with a nested `take`) and the real total in `itemCount` (additive field); a daily summary of a big account no longer makes the page grow with the item count. The app shows `itemCount` and the first rows.

- Spec 137: purchase rows add `itemUnit`/`unitLocked`, the upsert takes `unit` for item rows (`422 UNIT_LOCKED`), close preview adds `unitConflicts`, close answers `409 UNIT_CONFLICT { rows }`. Old apps ignore the new fields; deploy the backend first.

**Stock closing resume (spec 138, breaking):** purchase `closing.by` changes from a user id string to `{ id, name }` and gains `expiresAt`; headers and pending items add `closingDraft`; the lock lasts 3 minutes with a 60 s heartbeat; new `PUT|DELETE /stock/purchases/:id/closing/draft`, `takeOver` body and `X-Device-Id` header on `POST .../closing`, close preview `draft`/`draftChanges`, SSE `purchase.closing` / `purchase.closing_released`. Front and back ship together.

**Investment allocation (spec 139, additive):** new routes under `/investments/allocation` (see `api.md`), `score` (0..100 or null) on assets (`POST|PATCH` accept it, every asset item carries it, so strict frontend schemas must add it) and two new history entity types `ALLOCATION_TARGETS` / `ALLOCATION_SETTINGS` (the activity screen needs labels for them). The frontend ships after the backend.

**Investment reviews (spec 141, additive):** new routes under `/investments/reviews` and `/investments/assets/:id/reviews` (see `api.md`), notification preference type `INVESTMENT_REVIEW_DUE` (summary only, on by default), activity types `INVESTMENT_REVIEW` and `INVESTMENT_REVIEW_SETTINGS`. Old app versions ignore them. The daily summary line is the generic one (the due assets named by ticker); a dedicated "Reviews: ..." phrase is not built.

**Fundamental matrix (spec 142, additive):** new routes under `/investments/analysis-groups` and `/investments/assets/:id/analysis*` (see `api.md`), optional `answers` on the 141 review request, `matrix` on the review responses, activity types `INVESTMENT_ANALYSIS_GROUP` and `INVESTMENT_ASSET_ANALYSIS_GROUPS`. Old app versions ignore them. The enum values `AnalysisAnswer`/`AnalysisGroupKind` and the error codes `MATRIX_*` are part of the contract the frontend reads.

**Travel (spec 143, additive):** new routes under `/travel` (see `api.md`), activity module `TRAVEL` and entity type `TRIP`. Old app versions ignore them. The enums `TripStatus`, `TripTravelerKind` and the 422 error codes are part of the contract the frontend reads. A trip view carries `readOnly` (archived family) and, only when it applies, `suggestedStatus`, `currency` and `formerMember`.

**Trip expenses (spec 144, additive):** new routes under `/travel/trips/:id` (`expenses`, `link-candidates`, `links`), optional `tripId` on the five finance create bodies and on the transaction/month/invoice/projection filters and CSV export, `tripId` on transaction items and `lookups.trips`, `linkedCount` on the trip detail, activity actions `LINK`/`UNLINK`. Error codes `TRIP_NOT_FOUND`, `TRIP_LINK_NOT_ALLOWED` (reasons `SYSTEM_ROW`, `STOCK_PURCHASE`, `EXTERNALLY_LOCKED`, `OWNER_NOT_ALLOWED`, `ALREADY_IN_TRIP`), `TRIP_LINK_CONFLICT`. The CSV export gains a last `Trip` column; the import is read by the app, which must ignore it.

## Travel mode and local currency (spec 145)

Frontend contract: see `api.md`. Additive API (old clients ignore `estimated`/`local`/`travelMode`/`approx`); an old client that `PATCH`es `value` on an estimated row gets `422 USE_CONFIRM_AMOUNT`, so the frontend ships right after the backend. Money integers are in the minor units of their currency (JPY/CLP have no decimals). Rollback: drop the columns, the index and the flag; shrink the currency list only when no row uses a new code.

## Trip budget (spec 146)

New additive routes under `/travel/trips/:id/budget` (see `api.md`), `budgetLineId` on the trip expenses, enum `TripBudgetState` (`OK|WARNING|OVER|NONE`, identical in the app) and the activity entity `TRIP_BUDGET`. Money in BRL cents, shares in basis points. The app shows the budget above the trip expenses and edits it in a modal.

## Trip day panel (spec 147)

New route `GET /travel/trips/:id/day`, `inDaily`/`otherInDaily`/`perDay` on the budget, `date` on the expenses; enums `TripDayState` and `TripDayReason` are identical in the app. An old app saving a budget without the flags resets them to `true`.

## Trip report and comparison (spec 148)

Additive: new routes `GET /travel/trips/:id/report`, `GET /travel/compare`, `GET /travel/compare/candidates` and the `phase` filter of `GET /travel/trips/:id/expenses`; the frontend adds the report and compare screens (`/travel/[id]/report`, `/travel/compare`), `TripPhase` is identical in both repos.

## Trip places (spec 149)

New routes under `/api/v1/travel` (see `api.md`); `destinations[].id` is new on every trip read, and the trip edit form must send it back so the places keep their destination. Costs are informative (per person) and never enter the trip totals.

## Trip itinerary (spec 150)

New routes listed in `api.md`. Contract points for the app: `scheduledOn` on place items, `shiftItinerary` on the trip PATCH, `PUT .../days/:date` answers `{}` when both fields were cleared, history entity types `TRIP_ITINERARY_ITEM` and `TRIP_ITINERARY_DAY`.

## Trip bookings (spec 151)

New enums `TripBookingKind` (`FLIGHT|LODGING|CAR_RENTAL|TRANSPORT|ACTIVITY|INSURANCE|OTHER`), `TripBookingStatus` (`TO_BOOK|CONFIRMED|CANCELLED`), `TripBookingEvent` (`START|END`), itinerary item kind `BOOKING`, activity entity `TRIP_BOOKING`. The app consumes `/travel/trips/:id/bookings`, `/travel/bookings/:bookingId[...]`, `tripBookingId` on the finance creates, `bookingId` + `lookups.bookings` on the trip expenses and the booking items/lookups/`nextBooking` of the itinerary (see `api.md`). Money amounts are minor units of the booking currency (BRL or the trip currency); `totals.*Brl` are BRL cents (`approx` when a rate was used).

## Booking attachments (spec 152)

New routes under `/api/v1/travel` (see `api.md`), `attachmentCount` on bookings and itinerary lookups, activity entity `TRIP_BOOKING_ATTACHMENT`. The app uploads one file per request (multipart `file`, optional `name`), shows `limits`, and opens files through `POST attachments/:id/link` URLs (relative; prefix the API base). The shipped app ignores `attachmentCount`.

## Calendar export (spec 153)

New routes under `/api/v1/travel` (see `api.md`). The app composes `https://…`, `webcal://…` and the Google subscribe URL from its API base and the feed `path`; `subscribeTargets.google` is false unless the API's feed route is publicly reachable (`TRAVEL_CALENDAR_GOOGLE_SUBSCRIBE_ENABLED`). The app mirrors `countTripCalendarEvents` and `mapsUrlForPlace` with the same test cases and sends its language as `locale` on create/patch/download. New required env `TRAVEL_CALENDAR_FEED_SECRET` (compose files, `docs/production.md`).

## Home trip card (spec 154)

New `GET /api/v1/travel/home` and `PUT|DELETE /api/v1/travel/trips/:id/home-dismissal`; additive. The frontend sends the Home owner filter ids as `ownerIds` and its local day as `today`, reads `placement` instead of recomputing it and ignores line kinds it does not know. `PATCH /travel/trips/:id` now also clears the dismissals when the status becomes `IN_PROGRESS` or `PLANNING`.

## Preparation checklist (spec 155)

New routes under `/api/v1/travel` (see `api.md`); additive. `GET /travel/home` BEFORE `lines` may carry `{ kind: 'CHECKLIST', ... }` first (open enum: the 154 client ignores it) and now caps the card at four lines (Places, then Itinerary drop first). The client sends its local day as `today`, the app language as `locale` on apply and the templates list, and refetches the checklist after a write (write responses use the server's UTC day). Frontend: `docs/ai/modules/travel.md`.

## Packing list (spec 156)

New routes under `/api/v1/travel` (see `api.md`); additive, no change to the 154 Home card or the 155 checklist. The client previews apply from `GET /travel/packing-templates` (the `BASIC` items live in the backend, both locales) and sends `travelerId`/`locale` on `POST trips/:id/packing/apply`. `effectiveQuantity` is computed on read, so editing the trip dates changes it with no item write. Ticks and "Repack for the return" are not in the activity history.

## Travel push reminders (spec 157)

Additive: two routes, five preference types plus `groups`, `kind: "REMINDER"` and travel item fields. The shipped app must show unknown kinds/types as a generic row; the app route of a notice is `data.route` (`/travel/trip/:id[/bookings?bookingId=…|/checklist|?add=expense|?focus=today|?focus=budget]`). Reminders are read from the user's current time zone (`timeZone` preference).

## Travel weather (spec 158)

Additive: `destinations[].geoStatus|geoLabel` on trip payloads, `GET trips/:id/weather`, `GET .../city-candidates`, `PUT .../city`, Home line kind `WEATHER { destinationId, min, max, rainDays, cities }`, notice snapshot `event: 'EVE'` + `weather`. The app does not send `Accept-Language` on native, so city labels default to English there.

## Travel split (spec 159)

New routes under `/travel` (see `api.md`), error codes `SPLIT_NOT_AVAILABLE`, `SPLIT_GROUP_INVALID`, `SHARE_*`, `GUEST_EXPENSE_*`, `FX_RATE_REQUIRED`, `409 TRAVELER_HAS_SHARES { travelers: [{ id, name, shareCount, paidCount }] }` on the trip PATCH (resend with `redistributeShares: true`). Money is BRL cents; a guest expense keeps its own currency and the rate of the day (`fxRateSource` `AWESOMEAPI|PTAX|MANUAL`).

## Travel settlements (spec 160)

New routes in `api.md`; the client keeps the split `net` meaning ("after settlements"), reads `settlement` from the split summary, shows the AFTER-card `SETTLEMENT` line and "Edit in the trip" for rows with `tripSettlement`. Group keys are the 159 keys (`HOUSEHOLD`, `GROUP:<id>`, `TRAVELER:<id>`).

## Travel savings goal (spec 161)

New routes in `api.md`. The client sends its calendar `today` to the goal GET and PUT routes, hides Create/Edit/Adjust when `readOnly`, opens the 098 transfer modal prefilled for "Create monthly transfer" and then links the series with `PUT .../savings-goal/transfer`, and shows the Home `SAVINGS` line (an older client ignores the kind). The 146 move preview gains two optional fields.

- **Spec 162 (frontend contract):** `GET /travel/trips/:id/currency`, `POST .../currency/purchases|exchange-back`, `PUT|DELETE .../currency/plan`, `POST|PUT|DELETE .../wallets[...]`, `POST .../wallets/:accountId/count`; `TripHomeLineKind.CURRENCY`; `NotificationType.TRAVEL_FX_ALERT` (group TRAVEL); extra fields `wallets` on the day, `walletAccountIds` on travel-mode and `exchangeResult` on the report; `createdId` on the purchase and exchange-back responses. Enums stay identical in both repos.
- **Spec 163 (frontend contract):** `GET /travel/trips/:id/closing[/groups/:key]`, `POST /finance/transactions/confirm-amounts`, `iofAmount` on `confirm-amount` and finance rows, `PUT|DELETE /travel/trips/:id/wallets/:accountId/leftover-kept`, `PUT /travel/closing-preferences`, `closedAt`/`closingAvailable` on the trip, `iofPaid`/`closedAt` on the report, Home AFTER line `CLOSING`, push type `TRAVEL_CLOSING` (open enum for the client), notice routes `/travel/trip/:id/closing`. Deviation: the trip detail carries `closingAvailable` (pure), not `closing.pendingTotal`; the client reads `GET closing` for the count.
