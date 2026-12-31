# Data layer (`src/modules/<m>/data`)

Chain: `<Name>Repository` (implements domain `I<Name>Repository`) → `I<Name>Datasource` → `<Name>Datasource` (Prisma) ; `<Name>Mapper` converts row ↔ entity.

## Datasource (`data/datasource/<Name>Datasource/index.ts`)

`@Injectable()`, injects `Database` from `@shared/infra/db/Database` and uses `this.db.client.<model>`. Takes/returns **Prisma types** (`import { User } from '@db/client'`), no entities, no business logic. Interface in `data/repository/datasource/I<Name>Datasource.ts`.

```ts
async findById(id: string): Promise<null | User> {
  return this.db.client.user.findUnique({ where: { id } });
}
```

Object keys sorted alphabetically (`data` before `where`). Prisma returns `null` for missing rows.

Relations and performance (spec 071): with the default strategy every `include` adds one SQL query per relation (one bind parameter per parent row), even when the parent returns nothing.

- A bounded read with relations (one row, one invoice, a period) passes `relationLoadStrategy: 'join'` (preview `relationJoins`): one statement. An unbounded list (whole history) and the CSV export leave it unset (Prisma 7's default is already `join`; forcing per-relation queries raised the unbounded p50 by ~25% on the perf dataset, spec 071). `relationLoadStrategyFor(source, filter)` (`data/datasource/relationLoadStrategy`) decides for the transaction list; `findById` and `findCardPurchases` always pin `'join'`.
- Lists ordered by date end with `id` as tie-breaker, so the order is stable whatever the strategy.

## Mapper (`data/datasource/mapper/<Name>Mapper/index.ts`)

Static `toDomain(raw)` and `toPersistence(entity)`. Prisma `snake_case` ⇄ entity `camelCase`; `null` ⇄ `undefined` for optionals (`raw.photo_url ?? undefined`, `photoUrl ?? null`). Timestamps (`created_at`/`updated_at`) are DB-managed — the mapper sends `null` and the datasource doesn't write them.

## Repository (`data/repository/<Name>Repository/index.ts`)

`@Injectable()`, `@Inject('I<Name>Datasource')`. Calls datasource, maps with the mapper, returns entities (`undefined` when the row is `null`). No business rules.

## Adding persistence for a module

1. Prisma model + migration (`database.md`).
2. `I<Name>Datasource` + datasource + mapper + repository (+ tests/mocks for each).
3. Provide both tokens in `<module>.module.ts`.
4. Update the frontend contract if fields are user-visible (`integration.md`).

Prisma client is generated to `generated/prisma` (gitignored); after schema changes run `yarn prisma generate` before type-check/tests.

### Atomic ledger updates (spec 028)

A write that changes money (`FinanceTransactionDatasource.create/update/delete`) runs in ONE Prisma interactive `$transaction`: update/delete first read the stored row with `SELECT … FOR UPDATE` (`data/datasource/ledger`), the domain function `ledgerDeltas(before, after)` returns the net increment per account (ascending account id, zero deltas dropped), and each account gets `ledger_balance = ledger_balance + delta` through Prisma's atomic `increment` (never read, add, write). Reads never sum the history: `FinanceAccountDatasource.findFutureSums` is one grouped `$queryRaw` over the rows dated after `today`, served by the `(account_id, date)` index; current = ledger − Σ signed(date > today), projected = ledger − Σ signed(date > end of month).

### Write transactions: minimal work under lock (spec 085)

`FinanceTransactionDatasource.create/update/delete` keep the locks for as few statements as possible:

- Inside the `$transaction` they `select` only `WRITE_SELECT` (account, owner, paid, type, value) of the written row, never the relations; the ledger and the tags need nothing else.
- Update and delete take the whole lock scope with ONE statement, `lockWriteScope` (`data/datasource/ledger`): a materialized CTE locks the cards (the stored row's card plus the one the write moves to, `ORDER BY id FOR UPDATE`) and the row select that depends on it locks the row and returns its scalars and owner. The order stays cards (ascending id) → row, the same as the invoice payment, so they never deadlock. Create has no row to lock yet and uses `lockCards`.
- The response row (`TRANSACTION_RELATIONS`, one `'join'` read through `findById`) is read AFTER the commit (`readAfterCommit`; 404 if the row vanished in between).
- Update/delete use cases check the stored row with the relation-free `findTransactionScalarsById` (`TransactionScalars`) before the write.
- `maxQueriesInTx` in `perf/budgets/finance.json` caps the statements between `BEGIN` and `COMMIT` of the three routes (create/update 15, delete 10); `perf/write-transactions.perf.test.ts` measures them and 10+10 parallel creates on one card and one account.
- Not converted yet (they lock and read in their own shapes): installment plan writes, recurrence writes, `FinanceCardCreditRepository`/`FinanceCardCreditDatasource` (refunds, early payments), `FinancePrepaymentDatasource`, `createMany`/`createImportRows`.

### Card purchases (spec 029)

Purchase and payment writes lock the card row first (`lockCards`, `SELECT … FOR UPDATE`, ascending ids) and only then the transaction row, so a payment and a purchase on the same invoice serialize and never deadlock. Purchase create/update/delete reject a paid invoice (`assertInvoiceNotPaid`, 422). `LedgerEntry.accountId` is nullable: card purchases have no ledger effect. `FinanceInvoicePaymentDatasource.pay` re-sums the invoice inside the lock (409 when it changed) and, for ACCOUNT, creates the `INVOICE_PAYMENT` expense + ledger decrement in the same DB transaction; `undo` reverses both. `FinanceCreditCardDatasource.update` recomputes `invoice_month` of purchases in unpaid invoices when `closing_day` changes (same DB transaction). `FinanceCreditCardDatasource.findByIds` / repository `findCreditCardsByIds(ids)` load several cards in one query (empty ids: no query). `FinanceRecurrenceDatasource.findDue` selects scalars only (`DueRecurrenceRow`, no relations); the repository returns `DueRecurrence` (spec 070). `findByOwners` default source is ACCOUNT (no card rows, no `INVOICE_PAYMENT` rows).

### Installment plans (spec 030)

`FinanceInstallmentPlanDatasource` (every write = one `$transaction` that locks the card first, then asserts with `assertInvoicesNotPaid` / `assertNoPaidInstallment`): `create` (plan + `createMany` rows), `recreate` (delete rows + recreate, old and new card locked), `updateText` (plan + all rows, no paid check), `updateFromNumber` (rows `>= n`; a `value` is refused when one is paid), `delete`. `FinanceTransactionDatasource.update` skips the paid-invoice check when only description/category change; `countByCategoryIds` also counts plans (a plan keeps its category after "Only this one" recategorizations); `deleteAllByOwner` removes plans after transactions and before cards; the card closing-day update re-assigns installments with `reassignInstallmentMonths`.

### Card credits (spec 032)

`FinancePrepaymentDatasource` (`prepay`/`undo`: card lock first, eligible rows recomputed inside the lock, `original_months` JSON for undo, the record ↔ discount-row cycle is broken before deleting) and `FinanceCardCreditDatasource` (refunds + early payments: lock card → `assertInvoiceNotPaid` → cap/net re-check inside the lock → write; an early payment from an account also writes the `INVOICE_PAYMENT` debit row and moves the ledger, `deleteCredit` removes card row first, then the debit row). `FinanceTransactionDatasource.sumCardInvoices` returns the NET per invoice (EXPENSE − INCOME) and `early_paid`; the ACCOUNT list keeps `INVOICE_PAYMENT` rows that an early payment points at. `FinanceOwnerDataDatasource` deletes referencing rows first (early payments, refunds, prepayments), then the split headers and the empty transfers of the owner (fix-11) before recurrences, cards and accounts.

## Raw SQL: icon search (spec 058)

`FinanceCategoryIconDatasource` uses `Prisma.sql` tagged templates (parameters only, like `sumDashboardRows`): `to_tsquery('simple', 'pas:* & fol:*')` over `search`, ordered by exact name/label match, `ts_rank`, `sort`; the fallback (FTS empty and 3+ characters) uses `strict_word_similarity(text, search_text) >= 0.2` (0.3 misses transpositions such as `psata` → `pasta`). The terms come from the pure `toSearchTerms` (only `[a-z0-9]` survive, so no tsquery operator reaches SQL).

Transaction list keyset (spec 078): `findByOwners` takes `cursor` (`{ date, createdAt, id }`) and `limit`; it adds `date < d OR (date = d AND created_at < c) OR (date = d AND created_at = c AND id < i)` and reads `limit + 1` rows (the extra one tells a next page exists). Without `limit` it stays unbounded for the internal readers (family archive blockers, upcoming items). The cursor codec is the pure `TransactionCursor` domain service.

Upcoming reads (spec 082): `findUnpaidAccountRows(owners, to)` selects scalars only (`UnpaidAccountRowRecord`, no relations) with the ACCOUNT source rule shared with `findByOwners` (`ACCOUNT_SOURCE_WHERE`), `paid = false`, `date <= to` and `category.exclude_from_totals = false` in SQL; the repository returns `UnpaidAccountRow`. `countCardPurchases(keys)` / `countCardPurchasesByInvoice(keys)` is one `groupBy ... _count` instead of loading the purchases. `GetProjectionsUseCase.execute` loads the cards of all series once through `findCreditCardsByIds` and passes them to `project(..., cards)` (callers without the map still read one by id).

Transaction search in SQL (spec 084): `q` reaches the repository as pure `SearchTerms` (`toSearchTerms` in `TransactionSearch`: trimmed text, category ids resolved by `ResolveSearchCategoryIdsUseCase`, optional amount range). `findByOwners`/`findCardPurchases` first select the matching ids with one `$queryRaw` (`searchSql`: `foldedLike` on description and notes, `category_id IN`, `ABS(value) BETWEEN`, all parameters, plus a coarse window of owners/source/period or invoice keys), then load them with Prisma (`id IN`, the usual filters, order, keyset and `take limit + 1`). The dashboard's `sumDashboardRows` shares `searchSql`. `GetInvoicesForListUseCase` takes `purchaseCount` from `countCardPurchasesByInvoice` when a text filter is active. `perf/search-equivalence.perf.test.ts` compares the SQL result with `matchesTransactionQuery` (kept for the projections) over the 2-year window of the pinned dataset.

Batched row updates (spec 086): `batchUpdate(tx, table, keyColumn, columns, rows)` (`data/datasource/batchUpdate`) runs ONE `UPDATE ... FROM (VALUES ...)` per chunk of 500 rows (`BATCH_CHUNK_SIZE`) through `$executeRaw` with `Prisma.sql`: table and column names must match `^[a-z_][a-z0-9_]*$` (the only thing interpolated, quoted), every value is a bound parameter with an explicit cast from `BatchCast` (`char(7)`, `text`, `integer`, `boolean`, `date`; a NULL is `NULL::text`), a duplicate key or a row whose values don't match the columns throws before any statement. Used for the invoice months of a series split (`FinanceRecurrenceDatasource.patchRows`), the card closing-day reassignment (purchases and installments in one call) and the prepayment undo (`invoice_month` + `prepayment_id = NULL`). Do NOT use it for ledger increments: `UPDATE ... FROM VALUES` doesn't lock rows in a defined order, and `financial_accounts` locks stay ascending by id; per-row loops sum with `sumLedgerDeltas` (`data/datasource/ledger`: net per account, zero totals dropped, sorted by id) and apply once (`insertRows`, recurrence create, `reversalOf`).

Stored invoice totals (spec 090): EVERY write of a card row (create, update, delete, move between invoices or cards, import, refund, early payment, prepayment, installment, recurrence create/materialize/edit/remove, closing-day reassignment, owner purge) calls `refreshCardInvoiceTotals(tx, keys)` (`data/datasource/cardInvoiceTotals`) inside the same database transaction, after the card locks (cards -> rows, so the materialization and `removeFrom` lock the card first). `keys` are the (card, invoice month) pairs touched BEFORE and AFTER the write (`invoiceTotalsKeysOf(rows)` for rows in memory, `invoiceTotalsKeysWhere(tx, where)` to read them); the statement recomputes those pairs exactly from their rows (idempotent, a superset is harmless; a pair with no rows is deleted) in ONE `$executeRaw`. This replaces the spec's "apply deltas": nothing to get wrong per site except missing a pair, and the card lock serializes writers. A new writer of `financial_transactions` must call it; `scripts/card-invoice-totals.writes.test.ts` fails until the datasource is listed there. Text-only writes (category copy, installment text) and account-only rows (invoice payment debit) do not need it. Budgets: `maxQueriesInTx` of the recurrence split, the card update and the prepayment undo rose by 1-2 for the refresh.

Stored invoice totals read (spec 091): `IFinanceTransactionRepository.findInvoiceTotals(cardIds)` reads `financial_card_invoice_totals` (net = `expense - income`, `early_paid`) ordered by card and month; it replaced the whole-history grouped `sumCardInvoices` (removed, a test fails if it comes back). `ComputeCardInvoicesUseCase` is the only caller, so every route (list, invoices, dashboard, daily balances, upcoming, month endpoint) reads the table. Run `yarn perf:invoice-totals:check` before a PR that touches a card-row write.

## Transfers (spec 098)

`FinanceTransferDatasource`: every write is ONE `$transaction`; accounts locked with `lockAccounts` (ascending id) and the transfer row with `FOR UPDATE`; rows are planned by `planRows` (out on the origin, in on the destination only once `amount_in` is known, fee on the destination dated with the in side) and reconciled by category on edit; ledger deltas are summed per account (`sumLedgerDeltas`) and applied once. `createSeries`, `materializeSeries` (locks the series row and checks `expected_last`), `deleteSeriesFrom`, `createMany` (CSV) and `updateSeriesTemplate` share `insertTransfer`. `findByOwners` on recurrences takes `transfers: 'EXCLUDE' | 'ALL' | 'ONLY'` (default `EXCLUDE`) and its `account_id` filter matches the origin OR the destination of a transfer series.

## External lock and linked income rows (spec 107)

`financial_transactions.external_lock` (`TransactionExternalLock`) is set only by the investment datasource when it writes the finance row of an income (`IncomeDatasource.writeIncome`); finance reads it as a scalar (`TransactionEntity.externalLock`, `TransactionScalars.externalLock`) and `UpdateTransactionUseCase`/`DeleteTransactionUseCase` answer `422 { code: EXTERNALLY_LOCKED }` before any other check on such a row. CSV import never sets it. Unlike the 102 operation rows (guarded by their system category), income rows use a normal user INCOME category.

## Corporate events (spec 108)

`CorporateEventDatasource`/`CorporateEventRepository` (market data without owner and the suggestions), `InvestmentDatasource.writeEvent` (create or edit an event, approving its suggestion in the same transaction) and `writeOperation` with `fraction_of_operation_id` (a fraction sale, finance row per spec 102). `data/datasource/corporateEvent` holds `assertPositionValid` (negative position, event with no position, fraction sale without its fraction; keeps each sale's quantity and unit price in step with its event's fraction) and `recomputeEventSuggestions` (pending suggestions follow the position at their data-com); `deleteOperation` of an event deletes its fraction sale and that sale's finance row, reverses the ledger and marks the suggestion `DISMISSED`. Raw operation rows become calculator input through `InvestmentMapper.toPositionOperation` and `POSITION_SELECT`.

## Income series (spec 115)

`data/datasource/incomeSeries` holds the transaction helpers: `insertOccurrencesIn` (finance rows and incomes in batches of 500 with pre-generated ids, the ledger moved once with the sum of the received ones), `deletePlannedIn`, `lockSeries` and `syncIncomeSeries(tx, assetId)`, called next to `recomputeSuggestions` in every operation write (including both assets of a conversion): planned occurrences follow the position at their ex-date, the first with no position ends the series (`POSITION_ZERO`) and the planned ones from there are deleted with their rows. `IncomeSeriesDatasource` has the writes (`createSeries`, `materialize` idempotent under the series lock, `splitSeries`, `endSeries`, `deleteSeries`, `updateSeries` rewrites planned occurrences through `writeIncomeIn`). `writeIncomeIn` handles `withFinance` (no row, or `true -> false` deleting the row and adjusting the ledger) and writes `received` with the row's `paid`. Status reads use `received`.

**Stock (spec 116):** `StockDatasource.applyMovement(itemId, userId, planner)` runs one `$transaction`: `SELECT … FOR UPDATE` on the item row (movements of one item serialize), reads every lot, runs the planner (the use case's pure plan; throwing aborts without writing) and writes each operation (lot update/create + movement) in order; the response item is read after the writes. The list reads items, then the open lots of those items in a second statement (no `include`). `findCatalogByOwners` reads categories and locations of every owner in two statements. Suggestions are ONE SQL statement (`word_similarity` through `<%` with `pg_trgm.word_similarity_threshold` set per transaction, and pgvector `<=>` when an embedding is given) over the requested owner's items only; embeddings are written after the item write, never inside it (`RefreshStockEmbeddingUseCase`, `yarn stock:embeddings:backfill`).
**Stock catalog (spec 125):** `StockCatalogDatasource.deleteCategory/deleteLocation(id, move?)` run ONE `$transaction`: with `move` one set-based `stockItem.updateMany({ where: { category_id|location_id: { in: subtree } }, data: { …: to } })` before the delete (the FK would otherwise null them); `updateCategory/updateLocation({ cascade })` write the row, the icon of every cascade id (one `updateMany`) and one `updateMany` per sent tone in the same `$transaction`. The pure decisions live in `application/service/CatalogAppearance` (`planDelete`, `buildCascade`, `assertIcon`); trees (`CategoryTree`: depth, path, descendants, `MAX_LOCATION_DEPTH = 2`) serve categories and locations; `GetStockCategories/LocationsUseCase` read per owner (`Promise.all`) and sum the item counts over each subtree.
**Stock quick movement (spec 117):** `applyMovement(itemId, userId, planner, { client_id, gesture_id })` stores the gesture on every movement and the idempotency key on the FIRST movement only (unique `(user_id, client_id)` where not null); inside the item lock a known key returns the stored movements (`replayed`) without planning. `applyGestureChange(gestureId, userId, planner)` locks the item, hands the planner the gesture movements, the lots and which lots had other/later movements, deletes the gesture movements and applies lot updates/deletes/new movements in one `$transaction` (undo and expiration change); the pure reversal is `GestureUndo.planUndo`, the window `UndoWindow` (10 min) and the expired-lot choices `ExpiredLotChoice.planConsumeWithChoice`. `findFrequentItemIds` is one grouped statement over `stock_movements` of the last 30 days.

**Stock shopping lists (spec 118):** the smart rows are kept in step by ONE data helper, `data/datasource/RestockSync.syncRestockRows(tx, itemIds, { clearDismissal })` (three set-based statements for any number of items: delete obsolete/misplaced AUTO rows and, for stock-only items, AUTO_EDITED ones plus the dismissals that no longer apply; create the owner's default list when missing; upsert the AUTO rows with `ON CONFLICT (list_id, item_id)` that only overwrites `AUTO`), mirroring the pure `StockRestock` rule in SQL. It is called inside the transactions of `StockDatasource.create/applyMovement/applyGestureChange/update` (a negative movement, or the undo of an entry, sets `clearDismissal`) and of `ShoppingListDatasource` (default switch, archive). When a sync creates the first default list of an owner it re-syncs every item of that owner once (`syncOwnerRows`), which is the one-off backfill. An item that changes owner turns its MANUAL/AUTO_EDITED rows into text rows in the same transaction. `ShoppingListDatasource.addRow/updateRow/deleteRow` own the merge, the AUTO → AUTO_EDITED freeze, the typed price on the item and `dismissIfNeeded`; `findCatalogByOwners` now also returns the active lists (one more parallel statement) so item views resolve `effectiveShoppingListId`.

Splits (spec 119): `FinanceSplitDatasource` writes header + parts + ledger (summed per account) + invoice totals in ONE `$transaction` (create, convert keeps the row id, update in place/create/delete, dissolve at one part, `setPaid`, delete); parts share the header `created_at` and the list order is `date, created_at, split_id nulls last, id` (`LIST_ORDER`, cursor carries `splitId`); `extendToSplitEnd` extends a page to the end of the split it cuts plus one sentinel row; `purchase_count` counts a split once (`COUNT(DISTINCT COALESCE(split_id, id))`).

## Purchases (spec 120)

`PurchaseRepository`/`MarketRepository` use `Database` directly (no separate datasource interface). `Database.runInTransaction(work)` opens one transaction and stores it in an `AsyncLocalStorage`: `Database.client` returns it inside `work`, and its `$transaction(cb)` just calls `cb(tx)`, so the finance use cases called by the closing callback join the stock transaction. Lock order: purchase row, stock items by id, then finance. Every purchase write appends a `stock_purchase_events` row and `pg_notify('stock_list_events')` in the same transaction.

Spec 123: `ForecastSync.recomputeForecasts(tx, itemIds, today)` reads the items, their open lots and ONE grouped statement of the window movements (item × day × type, OPEN excluded), rebuilds the start-of-day quantities backwards (`buildWindowDays`) and writes `forecast_*` with one `UPDATE ... FROM (VALUES)` per 500 items; `readItemMovementDays` feeds the weekly chart. `RestockSync` `facts` computes `next_trip` and `forecast_qty` in SQL (mirrors `NextTrip` and `forecastQuantity`). `StockDatasource` resolves the discard value inside the movement transaction and clears `leftover_dismissed_*` of every lot a movement touches; the waste screen is one `GROUPING SETS` statement plus the item rows and the first discard date.

## Activity history (spec 127)

- `ActivityDatasource` writes entry + items (chunks of 500) through `Database.client`, so inside the ambient transaction of the request; `existing` runs one `findMany` per entity type (`ENTITY_LOOKUP` maps each type to its table).
- `ActivitySnapshotDatasource` (`finance.ts`, `investment.ts`, `groups.ts`) is the ONE place where the activity module reads finance/investment tables, read-only, with `relationLoadStrategy: 'join'`; it returns `ActivitySnapshot` (label, amount, booking date, sources, user-editable `fields` with ids resolved to names, `refs`) and the rows of a batch group. New entity type = a reader there + a row in `ENTITY_LOOKUP`.
- Composite ids the routes need: invoice payment `cardId:YYYY-MM`, prepayment `plan:<planId>`, valuation `assetId:YYYY-MM-DD`, fixed-income `rate:<id>` / `adjustment:<id>`, CSV import `ownerType|ownerId`.

## Description dictionary query (spec 129)

- `FinanceTransactionDatasource.findDescriptionDictionary({ owners, from, to, today, limit })`: one `$queryRaw` with a ranked CTE (window functions per owner + folded description) and a `top3` CTE for `fixed_amount`; exclusions are in SQL (system category, `projected`, `transfer_id`, `split_id`, `stock_purchase_id`, `external_lock`, linked investment operation/income). The repository maps the snake_case record to `DescriptionDictionaryEntry`.

**Event upsert with source priority (spec 132):** `IncomeDatasource.upsertEvents` / `CorporateEventDatasource.upsertEvents` look the key up first; a lower-priority source never overwrites, a higher one overwrites the row (and turns a lower-source event of the same ex-date/data-com with another type into its own, new key); two events of the SAME source on one day stay separate. `MarketDataDatasource.recordCall` is one `INSERT ... ON CONFLICT DO UPDATE`.

## Stock brands (spec 133)

- `BrandSync`: `insertBrand` (checks the code in the item owner first, 409 with item + brand; `P2002` on the name index → 422 `BRAND_DUPLICATE`), `withBrands(client, items, full)` (one statement for all items: the list reads brands without barcodes, detail/writes with them), `setItemEstimate` (the manual price typed on an item row lands on the brand bought last, else the oldest active one).
- `StockDatasource`: `create` makes the first brand; `applyMovement` creates `new_brand` before the planner and passes `(item, lots, brands, createdBrandId)`; every movement gets the `brand_id` of its lot; an ENTRY price becomes the brand estimate; the DISCARD value chain is lot price → last price of the lot brand → cheapest last price among the item brands → NONE.
- Lot join rule: an ENTRY joins a closed lot only when brand AND expiration match (`findEntryLot`); an OPEN split keeps the brand; an undo merges an OPEN split back only into a lot of the same brand.
- `StockBrandRepository`: merge locks the items in id order, moves brands (a source default brand is renamed to the source item name, name clashes get ` (2)`), repoints lots, movements, price history, purchase rows and list rows (manual quantities summed, AUTO rows left to the sync), deletes the sources and runs `syncRestockRows`; split creates the item (copy minus min/ideal), moves the brand and everything that points to it and syncs both items.
- Shopping rows load `brands`, the latest 40 price points and the brand of the last ENTRY with the item (`WITH_ITEM`).

Purchase rows order (spec 135): `PurchaseRepository.findRows` orders by `checked_at DESC, id DESC`; `checked_at` means "last time the row entered the cart": `upsertRow` sets it to `now()` on create and when an existing row goes from `NOT_FOUND` to `IN_CART`, never on edits of a row already in the cart (idempotent replays return before the update).

- Spec 137: `PurchaseRepository.findRows`/`upsertRow` attach `item.stock` (ONE grouped lot sum, `withItemStock`); `close` runs `applyRowUnits` first (items locked in id order, re-checked empty, unit + limits updated, else `409 UNIT_CONFLICT`), and price history rows carry `unit`.

## Fundamental matrix (spec 142)

`AnalysisDatasource` (`IAnalysisDatasource`) and `AnalysisRepository`: every group write is one `$transaction` (`createGroups` appends at `max(position)+1` and can link the class defaults to the owner's ACTIVE assets, `updateGroup` drops the links of removed classes and archives the questions missing from the list); a unique violation becomes 409 `MATRIX_GROUP_NAME_IN_USE`. `findLatestAnswers` is one raw `DISTINCT ON (question_id)` over non-blank answers. The review answers are written by `ReviewDatasource.insertReview` as a nested `createMany` in the same statement block as the review.

## Travel (spec 143)

`TripDatasource` (`ITripDatasource`) and `TripRepository` (thin: maps rows with `toTripEntity`, builds `hasMore` from a page of `limit + 1`). Reads join destinations and travelers (+ the user name) with `relationLoadStrategy: 'join'`; the list orders CURRENT by `status desc` (enum order puts `IN_PROGRESS` before `PLANNING`), `start_date`, `id` and PAST by `start_date desc`, `id`, both keyset on `(rank, start_date, id)`; counts are one `groupBy status`. `update` is one `$transaction` (destinations replaced, travelers deleted/updated/created by id). `convertMembersToGuests` renames a clashing guest name with ` (2)`. Guest suggestions are one raw query grouped by `lower(immutable_unaccent(name))`.

## Trip links (spec 144)

`FinanceTripDatasource` + `FinanceTripRepository` (`IFinanceTripRepository`): `findRows` (scalars + names in one join read), `findCandidates` (ONE `UNION ALL` statement over singles, plans, series, splits and transfers with keyset `(date, group_id)`), `findGroups` (what rule 5 needs), `linkGroups` (headers then rows in ONE `$transaction`, `null` when a header got a trip meanwhile), `unlinkRow` (scope rules: a series header is cleared on `THIS_AND_NEXT`/`ALL`, a plan header only on `ALL`), `unlinkUserFromFamilyTrips`. It only sets `trip_id`, so it is in `NO_TOTALS_EFFECT` of the invoice-totals writer test. `trip_id` is passed on create by the five create chains; a `THIS_AND_NEXT` split of a linked series gives the new series the trip.

## Booking attachments (spec 152)

`TripBookingAttachmentDatasource`/`Repository`: inserts at the end of the booking, one grouped count and one grouped owner-bytes statement (`SUM(size_bytes + thumb_size_bytes)` joining `trips`), `setOrder` in one statement (deferrable unique `(booking_id, position)`), `existingStorageKeys` in batches of 1,000. `TripBookingDatasource.delete` and `TripDatasource.deleteById` read the attachment keys `FOR UPDATE` inside the deleting transaction and return them.

## Finance inbox (spec 165)

- `FinanceInboxMapper` converts `finance_inbox_items` rows (plus the joined `token.name`) to `FinanceInboxItemEntity`; calendar `date`/`month` stay `YYYY-MM-DD`.
- `FinanceInboxDatasource`/`FinanceInboxRepository` (`IFinanceInboxDatasource`/`IFinanceInboxRepository`): `findOpen` (status `OPEN`, `OR owner/owner_id`, order `date, created_at, id`, `relationLoadStrategy: 'join'` for the token name), `countOpen`, `findById`, `create`, `update` (dynamic columns: `status`, `discarded_*`, `recorded_*`, `transaction_id`, `amount`...), `deleteById`, `deleteClosed(before)` (one `deleteMany` of `RECORDED` with `recorded_at < before` or `DISCARDED` with `discarded_at < before`), `findReinvestmentMonth`, `findRecentApiItem` (token + dedup key since a cutoff).
- `FinanceInboxVersionDatasource`/`FinanceInboxVersionRepository` (`IFinanceInboxVersionDatasource`/`IInboxVersionRepository`): one `findMany` over `finance_inbox_versions` for the owner list, `0` for an owner never written (mirror of the owner-version datasource, own table).
- Spec 165 B5 adds no data-layer code: the daily `FinanceInboxCleanupJob` reuses `CleanupInboxUseCase` → `FinanceInboxDatasource.deleteClosed(before)` (one `deleteMany` of `RECORDED`/`DISCARDED` rows older than 30 days), and `FinanceInboxNoticeCollector` reads through `GetInboxItemsUseCase` (one `findOpen` join query for the owners of the request).
- `FinanceTransactionDatasource.create` with `inbox_item_id`: inside the same `$transaction` (after card lock and invoice check) it runs `SELECT ... FROM "finance_inbox_items" WHERE id = $1 FOR UPDATE`; missing or `status != 'OPEN'` throws `409 INBOX_ITEM_NOT_OPEN` before creating the transaction; after the transaction is created it updates the item (`status = RECORDED`, `transaction_id`, `recorded_by`, `recorded_at`, `amount = created.value`). `inbox_item_id`/`recorded_by` are stripped from the transaction `data`.
- `FinanceOwnerDataDatasource.deleteAllByOwner` also deletes `financeInboxItem`, `investmentReinvestmentSettings` and `financeInboxVersion` of the owner (`PURGED_MODELS.finance`); family delete runs the same finance purge after deleting the family (inbox items/settings never block the delete).
- Activity: `INBOX_ITEM` and `API_TOKEN` have snapshot readers in `ActivitySnapshotDatasource/finance.ts` (the API token select never reads `token_hash`) and entries in `ENTITY_LOOKUP` (`financeInboxItem`, `apiToken`).

## Financings (spec 167)

`FinanceFinancingDatasource`/`FinanceFinancingRepository`/`FinancingMapper` (`financial_financings` with fees replaced by a nested write, `financial_financing_events`, paid BRL expense rows linked by `financing_id`). `FinanceTransactionDatasource.create` copies `financing_id`/`financing_month` from a FINANCING inbox item inside the recording `$transaction`; the inbox repository reads `findFinancingItems(ids, month)`.

## Savings goals (spec 168)

`FinanceGoalDatasource`/`FinanceGoalRepository`/`GoalMapper` (goals with sources written by one nested statement group that keeps the ids of the sources that stay; `finance_goal_months` upsert/freeze/skip). Inbox datasource/repository gain `findGoalItems`, `deleteOpenGoalItemsBefore` and the goal columns; the account repository gains `findPaidTransferInflows` (paid transfer-in rows grouped by destination and origin); the trip savings goal repository gains `findByOwners` (planned trips not started).

## Routine rooms and maintenance (spec 185)

`RoutineRoomDatasource`/`RoutineRoomRepository`/`RoutineRoomMapper` (tokens `IRoutineRoomDatasource`/`IRoutineRoomRepository` in `RoutineModule`). `RoutineMarkDatasource.findMarks` is ONE `$queryRaw`: the window rows plus the rows of the ONCE tasks plus (for `floatingTaskIds`) the latest mark per task with a scalar `closed_since_rotation`; the datasource deduplicates by mark id. `findTaskMarks({ floating })`, `findMarkSummaries({ floatingTaskIds })` and `findReportMarks({ floatingTaskIds })` add the latest-mark branch only when asked (otherwise the `findMany` path is unchanged); `findMaintenanceMarks` unions the window, the latest and the latest DONE mark in one statement. Day/week/timed task reads join `room` in the same query. `moveRoutine` moves the task rooms in the same transaction (`RoomMoveStep`: EXISTING / CREATE / CLEAR) and then clears any room that belongs to another owner.

## Routines consume stock (spec 186)

`RoutineStockDatasource`/`RoutineStockRepository` (`IRoutineStockRepository`): `findLinksByItems` (links with task, routine and owner in ONE joined read), `findMarkLabels`, `findTaskLinks`, `findDemandTasks`, `replaceLinks` (deleteMany + createMany in the caller's transaction), `moveLinks`, `deleteLinks`, `countByItems`, `deleteLinksByItemAndOwnerMismatch`. Task reads include the links with `relationLoadStrategy: 'join'` (no new statement). Stock: `StockDatasource.applyRoutineConsumption`/`revertRoutineGesture` (item locks in id order in ONE statement, lots, ONE `createMany` of movements, restock sync), `findSnapshots`, `findByNameKeys` (`lower(immutable_unaccent(trim(description)))`), `StockDemandDatasource.replaceForSources`; `ForecastSync` takes the demand rows in its first read. The activity task snapshot reads the linked item names in the task join.

## Routines linked expenses (spec 187)

`FinanceRoutineDatasource` (link, unlink, task change, group reads, member removal, counts) and `FinanceRoutineExpenseDatasource` (candidates, suggestions, rows page, totals) behind `IFinanceRoutineRepository`; link writes are `updateMany`/raw `UPDATE` (never a nested `{ create, deleteMany }`, Prisma runs `deleteMany` after `create`), rows are locked `FOR UPDATE` in id order. `RoutineDatasource.findRoutineWithTasks`/`findLookups`, `StockDatasource` writes `value_cents`/`currency`/`value_source` on routine `CONSUME` movements and `findRoutineConsumptionValues` groups them by local month and currency. Activity: the group reader `ROUTINE_EXPENSE_LINKS` (id = routine id) lists the transactions linked to the routine (description, date, amount, task name as the signature) so a link, an unlink or a task change records the rows it touched.
