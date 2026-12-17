# Application layer (`src/modules/<m>/application`)

## Use case

One class per directory: `use-case/<Name>UseCase/index.ts` (+ `index.test.ts`, `index.mocks.ts`). Named export, implements the base type from `@shared/application/use-case/types`:

- `UseCase<Output>` → `execute(): Promise<Output>`
- `UseCaseWithParams<Input, Output>` → `execute(params: Input): Promise<Output>`

```ts
export class UpdateUserUseCase implements UseCaseWithParams<UpdateUserInput, UpdateUserOutput> {
  constructor(@Inject('IUserRepository') private readonly userRepository: IUserRepository) {}

  async execute(params: UpdateUserInput): Promise<UpdateUserOutput> {
    const user = await this.userRepository.getUserById(params.id);
    if (!user) throw new NotFoundException();
    ...
  }
}
```

Rules:

- Depend on repository **interfaces** via `@Inject('I…')`; other infra via shared tokens (`'IPasswordHasher'`, `'IJwtProvider'`…).
- Business rules, existence/ownership checks and error throwing happen here, not in controllers or repositories.
- Output is a plain object with only what callers need (never `passwordHash`).
- Partial updates: distinguish "absent" from "explicitly cleared" (see `UpdateUserUseCase`: `'photoUrl' in params`).
- Not decorated with `@Injectable()` in existing code (Nest resolves via `@Inject` params); keep the existing style.

## Application DTOs (`application/dto/<UseCaseName>.ts`)

Zod schema + inferred types; independent from API DTOs (those live in `src/api/<name>/v<N>/dto`).

```ts
export const UpdateUserSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(100).optional(),
});
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;
export type UpdateUserOutput = { email: string; id: string; name: string; photoUrl?: string };
```

## Registering

Add the class to the module's `useCases` array (`providers` + `exports`) — see `user.module.ts`. Then inject it in the matching `api/<name>/v<N>/<name>.service.ts`.

## Existing use cases (user module)

`LoginByEmailUseCase` (verifies hash, signs JWT `{ user: { id } }`), `SignUpByEmailUseCase`, `FindUserByIdUseCase`, `UpdateUserUseCase`.

## Account deletion use cases (spec 024)

`user`: `UserExistsUseCase` (guard check), `ConfirmUserEmailUseCase` (404, 422 `Email does not match`, returns the stored email), `DeleteUserUseCase` (idempotent). `family`: `GetOwnedFamilyIdsUseCase`, `RemoveUserFromFamiliesUseCase` (one transaction: owned families + other memberships + pending invites to the email). `finance`: `DeleteFinanceDataByOwnerUseCase` (transactions → categories → accounts in one Prisma `$transaction`). `stock`: `DeleteStockItemsByOwnerUseCase`. **Purge-by-owner pattern:** each owned module exposes a use case `execute({ owner, ownerId }) → number` (rows deleted, idempotent) and registers it in the `OWNED_RECORDS_PURGES` list in `UserAPIModule`, next to `FAMILY_OWNED_RECORDS_CHECKS` in `FamilyAPIModule`.

## Family module use cases

`CreateFamilyUseCase` (validates name 1–50 trimmed), `GetUserFamiliesUseCase` (sorted), `GetFamilyByIdUseCase` (404 for non-members), `EnsureFamilyOwnerUseCase` (404 → 403), `UpdateFamilyUseCase`, `DeleteFamilyUseCase`, plus the exported cross-module contract composed only in `src/api`: `GetUserFamilyIdsUseCase.execute(userId) → string[]` and `CheckFamilyMembershipUseCase.execute({ userId, familyId }) → boolean`.

- `GetMonthSummaryUseCase` (spec 080): pure summary of a month from already-loaded parts (`accountRows`, `invoices`, `projections`); rules ported from the app's `getMonthSummaryUseCase` (card purchases count on their invoice month, projections only after the current month, `excludeFromTotals` skipped).

## Recurrence materialization gate (spec 081)

- `MaterializationGate` (`finance/application/service/MaterializationGate`) is an in-memory singleton provided by `FinanceModule` (not exported). `MaterializeRecurrencesUseCase` runs its body through `runOnce(ownerIds, today, task)`: owners already checked for the month of `today` within `FINANCE_MATERIALIZATION_GATE_TTL_MS` (default 60000, `0` = off) are skipped, concurrent calls with the same owner set share one run, a failed run marks nothing, and archived owners are never marked.
- Every use case that creates, changes or ends a series (or the rows it generates) calls `materializationGate.invalidate([ownerId])` after its write: `Create/Update/Delete/SplitRecurrence`, `DeleteOccurrence`, `MaterializeOccurrence`, `EndRecurrencesBySource` (account/card archive), `DeleteTransaction` (recurrence rows) and `DeleteFinanceDataByOwner`. A new use case that writes through `IFinanceRecurrenceRepository` must do the same and be listed in `scripts/materialization-gate.writes.test.ts`, which fails otherwise.

## Preloaded inputs and invoice data (spec 083)

- **One read per request:** a use case that needs data its caller usually already has takes it as an optional input instead of reading again. `preloaded: { accounts?, cards?, categories? }` (`PreloadedSchema` in `dto/FinanceCommon`) on `GetDailyBalances` (accounts and cards, unfiltered, of the same narrowed owners), `GetDashboardRows` (cards, categories), `GetProjections`, `GetTransactions`, `GetInvoicesForList`, the dashboard summary/totals and `ExpandCategoryIds`/`ResolveSearchCategoryIds` (categories). Explicit parameters, no request-scoped DI.
- **Categories:** `LoadFilterCategoriesUseCase.execute({ accessibleOwners, filter })` is the single category read of a request: `undefined` (no query) unless the filter has `categoryIds` or `q`. The top-level caller loads once (`GetDashboardSummary`, `GetFinanceTotals`, `MonthService`, `GetProjections.executeChunked` for all windows) and passes `{ categories }` down; callees do `input.preloaded?.categories ?? await loader…`.
- **Invoices:** `CreateTransaction`, `UpdateTransaction`, `MaterializeOccurrence` and `CreateRecurrence` return the `invoiceData` they computed for `overLimit`; `GetTransactions` returns `invoiceData` of the CARD period lookup (`FindInvoicesInRangeUseCase.executeWithData`); services pass it to `ResolveCardRowsPaidUseCase` (`invoiceData`, only the missing cards are computed) and `CreateInstallmentPlan` passes `card` + `invoiceData` to `GetInstallmentPlan`.
- **Families:** `GetUserFamilyAccessUseCase` also returns the name; `FinanceAccessService.resolveWithNames` gives owners and names from one read (CSV export).
- Only reuse data loaded in the same request and, for writes, after the commit.

## Transfers (spec 098)

`CreateTransferUseCase` (accounts reachable and writable by both owners via `loadWritableSides`, pure `TransferRules` errors turned into 422 by `applyTransferRules`, optional `recurrence` creates the series and the occurrences due this month through `planMaterialization`), `UpdateTransferUseCase` (patch merged over the stored transfer; archived accounts allow only `paid`/`notes`; `scope THIS_AND_NEXT` limited to amount, description and notes and applied to the later unpaid occurrences and the series template), `DeleteTransferUseCase` (`scope` required on a series occurrence; `THIS_AND_NEXT` ends the series the day before), `GetTransferUseCase` (404 unless both sides are readable) and `GetTransferLookupsUseCase` (blanks the side the caller cannot read, `counterpartHidden`). `MaterializeRecurrencesUseCase` materializes transfer series (`DueRecurrence.toAccountId`) through `IFinanceTransferRepository.materializeTransferSeries`; the generic recurrence use cases answer 404 for a transfer series. CSV: `checkTransferRows` (service `ImportTransfers`) groups rows by `Transfer ID` with the pure `TransferImport` service; the transfers are written first in one transaction.

## Investment home summary (spec 109)

`GetInvestmentsHomeSummaryUseCase` (`{ accessibleOwners, ownerIds, today }` → `InvestmentsHomeSummary`) reuses `findAssetsByOwners` + `QuoteContextLoader.load` + `toAssetView`, then folds the views with the pure functions of `application/service/HomeSummary`: `toHolding(view, fxRate)` (BRL cents of one open position: calculated title at `fixedIncome.today.net`, USD at `market.usd.result` or the current rate, an asset with no price at its cost with `withoutPrice`), `summarizeHoldings`, `pickNextMaturity` (earliest `maturityDate >= today`, ties by name) and `sumReceivedIncome` (USD at the current rate). Every requested owner id must be in `accessibleOwners` (`ForbiddenException` otherwise, unlike `narrowOwners`); no assets → zeros without reading quotes or incomes; the month of `today` bounds the income read (`IIncomeRepository.findReceivedByOwners`, `countPendingSuggestionsByAssets`).

## Investments overview (spec 110)

- `GetInvestmentsDashboardUseCase` (`application/use-case`) reads every data set once (assets + operations, `QuoteContextLoader`, valuations, closes of the period + seed, USD history + current quote, incomes) and hands it to the pure `buildDashboard` in `application/service/DashboardView`; the number of queries does not depend on the number of assets or points. An empty owner answers empty blocks without reading quotes, closes or incomes.
- `PortfolioValuation` (`application/service`, pure): `valueAssetAt(input, on, fx)` (position through `calculatePosition` over the operations on or before the date, price = manual valuation on/after the latest close, else the close, else the operation price; USD at the rate of the date with the average-rate cost split; a calculated title at the net of the date; no rate = flagged, never a wrong BRL number) and `realizedInPeriod` (sales, fraction sales and redemptions dated in the period; USD at the rate of the operation).
- `DashboardBuckets` and `DatedSeries` live in `domain/service`: `bucketFor` (day ≤ 45 days, week ≤ 92, month above), `bucketEnds` (weeks end on Sunday, the last bucket is clipped to `to`), `bucketEndOf`, `incomeBucketEnds` (never finer than a week), `latestOnOrBefore`.
- Input DTO `application/dto/Dashboard.ts`: `from ≤ to ≤ today`, at most 10 years; owner access is checked in the use case (`403`).

## Income series (spec 115)

Use cases: `CreateIncomeSeriesUseCase`, `PreviewIncomeSeriesUseCase`, `GetIncomeSeriesUseCase`, `GetIncomeSeriesByIdUseCase`, `UpdateIncomeSeriesUseCase`, `GetIncomeSeriesProjectionsUseCase`, `MaterializeIncomeSeriesUseCase` (shared `materializeDueSeries`, gate `IncomeSeriesGate` with the finance gate's TTL env) and `RefreshIncomeSeriesUseCase` (monthly job, advisory lock `115001`). `IncomeSeriesRules` plans a series (`planSeries`, `assertPositionAtStart`, `assertMaxOccurrences`, `assertFrequencyAllowed`); `UpdateIncomeUseCase`/`DeleteIncomeUseCase` apply the `scope` (`THIS_AND_NEXT` splits through `splitSeries`; a received occurrence stays with the old series and the new one starts at the next number). Finance's `MaterializeRecurrencesUseCase` calls the external source before its own gate and `GetProjectionsUseCase` merges the source's items as account income projections.

**Stock shopping lists (spec 118):** `EnsureDefaultShoppingListUseCase`, `Get/Create/UpdateShoppingList*`, `GetShoppingListByIdUseCase`, `Add/Update/DeleteShoppingListRowUseCase`, `GetRestockSummaryUseCase` (ports in `IShoppingListRepository`); pure `ListEstimate` (half-up per row, `resolveUnitPrice` is the single price lookup the history of spec 120 plugs into), `ListGrouping`, `RowMerge`, `DefaultListName`; the application services `ShoppingListAccess` (404/422 checks, `assertItemShoppingList` for items) and `ShoppingListView` (cards, detail, row views). `Create/UpdateStockItemUseCase` validate `shoppingListId`; `planOwnerChange` also replaces the list by name; `DeleteStockItemsByOwnerUseCase` purges the lists.

## Purchases (spec 120)

`ClosePurchaseUseCase.execute(input, postFinance)`, `UpdateClosedPurchaseUseCase` and `DeleteClosedPurchaseUseCase` take a callback from the API layer that posts or cancels the finance side inside the closing transaction (the stock module never imports finance). Shared helpers: `PurchaseAccess`, `PurchaseView(Loader)`, `PurchaseClosing`.

Spec 123: `RefreshStaleForecastsUseCase` (gated by `StockForecastGate`, in-memory per instance, key `OWNER:ownerId` + day) runs before `GetStockItems`, `GetStockItemById`, `GetShoppingLists`, `GetShoppingListById` and `GetRestockSummary`; movement, item, list and closing writes recompute the forecast inside their transaction through `syncRestockRows`. New use cases: `GetConsumptionWeeksUseCase`, `DismissLeftoverUseCase`, `GetWasteUseCase`.

## Notification module (spec 124)

Use cases (`@notification/application/use-case/*`): center (`ListNotificationsUseCase`, `GetUnreadStatsUseCase`, `MarkNotificationReadUseCase`, `MarkAllNotificationsReadUseCase`), preferences (`Get|UpdateNotificationPreferencesUseCase`), devices (`List|Register|Update|Delete|MarkSeen...`, `SendTestPushUseCase` with an in-memory 5/hour limit), the tick pieces (`FindDueNotificationUsersUseCase`, `CreateSummaryNoticeUseCase`, `CreateUrgentNoticesUseCase`, `SendPendingDeliveriesUseCase`, `CheckExpoReceiptsUseCase`, `CleanupNotificationsUseCase`) and the hooks (`RemoveFamilyNotificationsUseCase`, `DeleteNotificationsByUserUseCase`). The module never reads stock or finance: `src/api/notification` collectors do (golden rule 2). Stock gains `FindExpiringLotsForOwnersUseCase` (one SQL over the lots of a page of owners, the item's own warning window). Pure domain services: `NotificationClock` (local date and minute from the IANA zone, due for summary/urgent, quiet hours, `pushNotBefore`), `SummaryComposer` (order, push text per locale, no amounts), `UrgentSelector`, `NoticeFilter`, `NoticeCursor`, `UnreadEtag`, `PreferenceRules`, `DeliveryRetry` (limits, 1/5/15 min retry, FAILED on the 4th failure).

**Resends (spec 131):** `ResendUnconfirmedDeliveriesUseCase` (tick step `resends`): `findDueResends` returns the SENT Web Push deliveries with `resend_count < 3` due now plus the stop flag computed in SQL (a sibling delivery `DELIVERED`, notice read, a device of the user seen after the notice); the pure `decideResend` adds "other local day" and "inside quiet hours" and DROPs (the row leaves the queue: `resend_count = 3`) or SENDs the same payload and delivery id. Ladder `nextResendAt` (30 min after the first send, 2 h after the 1st resend, 4 h after the 2nd, then nothing); a 2xx or a 429/5xx counts as a resend, 404/410 deletes the device; one `applyResends` statement per batch. `ConfirmDeliveriesUseCase` verifies the tokens. `ListNotificationDevicesUseCase` adds the delivery status of Web Push devices (`findDeliveryStatus`).

**Center page read (fix 5):** `findPage` returns `NoticePageEntry` (items are `NoticeListItem`: `dueDate`, `route`, `snapshot`, `state`, `type`) and the datasource selects only those item columns (`PAGE_ITEMS`); reading the whole item row of a 700-item summary doubled the route time (60 → 26 ms in the query). Add a column to the response only together with it in `PAGE_ITEMS`.

## Activity history (spec 127)

- Recording rule: a write route that is a USER action carries `@RecordsActivity({ action, entityType, idFrom?, group?, skipWhen?, entryAction?, extra? })`. The interceptor reads the item before (not on create) and after (not on delete), runs the handler, and `RecordActivityUseCase` writes one entry per owner touched; an update that changes no listed field records nothing; an update after which the item is gone is a delete; an update of an item that did not exist is a create.
- Automatic writes record nothing because they never pass through a decorated route (jobs, materialization on read, recalculation, invoice totals, suggestion creation). Side effects of a user write (materialized occurrences, re-planned income series) are not separate entries.
- Batch (FR 3): `group` returns `{ kind: ActivityGroupKind, id }` (`seriesGroup` for a scope THIS_AND_NEXT/ALL on a row of a series or plan, `wholeGroup` for the series itself, `importGroup` for a CSV import, `purchasePostingGroup` for a stock purchase close); the rows are read before and after and `diffItems` keeps the changed ones. No group, or no changed row, is a single entry.
- Adding a write route: decorate it, add its row to `src/api/activity/routes.test.ts`, and make sure its entity type has a reader. Read-only, preview and simulate routes are not decorated.

**Source chains (spec 132):** `MarketDataGate.open(caller)` reads the month's usage ONCE and returns a `MarketDataSession` (`isAllowed(provider)`: env/token, circuit, `isQuotaOpen`; `report` updates memory and `IMarketDataRepository.recordCall`, one statement per call). `SourceChain.run` sends a request through `chainFor(kind, market)` per ticker (what a provider did not return goes to the next one, tickers nobody returned keep their data and `fetched_at`), `runOne` for search/validation/FX, `callProvider` for a fixed provider (history backfill, kinds, status test). `QuoteFetcher.fetchMarket` returns `{ failed, fetched, missing }` and stores the close outcome; `FetchMarketEventsUseCase` fetches events ONCE per ticker (oldest `investment_event_fetches` first) for both `RefreshIncomeEventsUseCase(fetched?)` and `RefreshCorporateEventsUseCase(fetched?)`; `GetMarketDataNoticesUseCase` feeds `MarketDataNoticeCollector` (`api/notification`). Not built: the "back to normal" notice in the center.

**Investment reviews (spec 141):** `GetReviewsUseCase` (one owner, featured + queue + agenda, stored quotes through `toReviewNumbers`), `GetReviewsSummaryUseCase`, `SetReviewSettingsUseCase` (on = `initialSpread`, off = clear dates, new window = `respread` of the future dates), `MarkAssetReviewedUseCase` (snapshot + next date + optional score in ONE `IReviewRepository.withLock`), `PostponeReviewUseCase`/`UndoPostponeReviewUseCase` (10 min), `GetAssetReviewsUseCase` (keyset pages of 20), `FindDueReviewsForOwnersUseCase` feeding `InvestmentReviewNoticeCollector` (`api/notification`, summary only: the tick drops `INVESTMENT_REVIEW_DUE` from the urgent candidates). `DeleteInvestmentsByOwnerUseCase` also deletes the review settings.

**Fundamental matrix (spec 142):** group use cases `GetAnalysisGroupsUseCase`, `CreateAnalysisGroupUseCase`, `UpdateAnalysisGroupUseCase` (names unique among non-archived, limits as 422 codes, question ids must belong to the group), `ReorderAnalysisGroupsUseCase`, `GetMatrixTemplateUseCase`, `ImportMatrixTemplateUseCase`, `CopyAnalysisGroupsUseCase` (readable source, writable target); asset use cases `GetAssetAnalysisUseCase`, `GetAssetAnalysisFormUseCase`, `GetAssetAnalysisHistoryUseCase`, `SetAssetAnalysisGroupsUseCase`; service `AnalysisGroupSync` (`onCreated`/`onChanged`) called by `CreateAssetUseCase`, `UpdateAssetUseCase` (class or owner change) and `CreateConversionUseCase` (new destination), after the asset write like `ReviewAgendaSync`; `MarkAssetReviewedUseCase` builds one answer row per active question of the asset's groups, recomputes with `computeMatrix` and writes them in the review `insertReview` call; `DeleteInvestmentsByOwnerUseCase` purges the groups.

**Travel (spec 143):** `CreateTripUseCase`, `UpdateTripUseCase` (merges the stored trip with the patch, `buildTripWrite` validates the merged state, personal to family move, `reconcileTravelers` keeps traveler ids), `DeleteTripUseCase`, `GetTripByIdUseCase`, `ListTripsUseCase` (owners narrowed by `ownerId`, page + counts in parallel, cursor built from the last item), `GetGuestSuggestionsUseCase`, `DeleteTripsByOwnerUseCase` (family delete, account purge `travel`) and `ConvertMemberTravelersToGuestsUseCase` (member removal, account deletion per member family). The API layer passes `accessibleOwners`, `memberUserIds` (the owner user, or the JOINED members of the target family), `iconCatalog` (only when an icon is sent) and `today`. Services: `TripAccess` (404/422 helpers, `toTripView`), `TripWrite` (`buildTripWrite`).

**Trip links (spec 144):** finance `LinkRowsToTripUseCase`, `UnlinkRowsFromTripUseCase`, `FindTripRowsUseCase` (rows + recurrence projections through `GetProjectionsUseCase` with the trip filter, only series the caller reads), `FindTripLinkCandidatesUseCase`, `CountTripRowsUseCase`, `UnlinkUserRowsFromFamilyTripsUseCase` (member removal, called by `FamilyMemberService`); the create use cases take `trip: { id, owner, ownerId }` and `resolveTripLink` (service `TripLinkGuard`) checks archive and owner rules. Travel `AssertTripLinkableUseCase` (404 `TRIP_NOT_FOUND`, 422 archived on write) and `GetTripLookupsUseCase`. Not built: other members' personal recurrence series are not projected into "Planned"; `q` of the candidates matches description and notes only (not category or amount).

## Travel mode and local currency (spec 145)

Finance: `ConfirmTransactionAmountUseCase` (a value edit through `updateTransaction`, so ledger and invoice totals follow), `local` validation in `CreateTransactionUseCase` (the API passes the trip's `currency` in the trip ref), the `USE_CONFIRM_AMOUNT`/`local` recompute in `UpdateTransactionUseCase`, `FindTripRowsUseCase` takes `resolveRates` (the API wires it to investment's `GetFxRatesOnOrBeforeUseCase`: ONE query, only when a foreign-currency row exists, 30 day window) and `estimatedOnly`. Investment: `GetFxRateForDateUseCase` (stored → AwesomeAPI → PTAX, stores the rate, 30 per user per minute in memory) and `GetFxRatesOnOrBeforeUseCase`. Travel: `GetActiveTravelModeTripsUseCase` (one query) and `SetTravelModeUseCase`.

## Trip budget (spec 146)

Travel: `GetTripBudgetUseCase` (budget + `readOnly`), `SetTripBudgetUseCase` (validates, takes the allowed categories the API read in finance, one `$transaction` through `ITripBudgetRepository.save`), `DeleteTripBudgetUseCase`; `UpdateTripUseCase` takes `keepBudgetCategoryIds` on a move. Finance: `GetTripBudgetRowsUseCase` (shares `findTripProjections` with `FindTripRowsUseCase`, which also filters by `categoryIds`/`excludeCategoryIds`), `GetCategoryAncestorsUseCase`, `GetAllowedBudgetCategoriesUseCase`, `GetPopularTripCategoriesUseCase`; `IFinanceCategoryRepository.findSystemCategoryIds`, `IFinanceTripRepository.findPopularCategoryIds`.

## Trip day panel (spec 147)

`GetTripBudgetRowsUseCase` takes `byDate` and returns `dated` (effective sums per category, system flag and day, no planned rows) in the SAME single read; `FindTripRowsUseCase` takes `date`. The API `TripDayService` aggregates the trip, the dated sums, ancestors and today's rows into `GET /day`; rules live in the domain services.

## Trip report and comparison (spec 148)

`GetTripBudgetRowsUseCase` takes `detail: true` and returns every effective row (`TripDetailRow`) beside the 146 sums; `GetTripsDetailRowsUseCase` reads the rows of several trips in ONE `findRowsByTrips` and ONE rate read; travel `CompareTripsUseCase` (404 on any unreadable id, 2 to 4 distinct ids) and `ListCompareCandidatesUseCase`; `ITripRepository.findByIds/listCandidates` and `ITripBudgetRepository.findByTripIds` read in batch. The API aggregates in `TripReportService`.

## Trip places (spec 149)

Use cases in `travel`: `ListTripPlaces` (takes `resolveRates`/`minorFactor` from the API), `CreateTripPlace`, `UpdateTripPlace` (`null` clears; an archived category already on the place is kept), `DeleteTripPlace`, `SetPlaceVisited`, `ClearPlaceVisited`, `ListVisitedPlaces` (filters, orders and pages in memory over ONE read), `ListPlaceCategories`, `Create|Update|DeletePlaceCategory`, `DeletePlaceCategoriesByOwner` (family delete and account purge, after the trips). Shared services `PlaceAccess`, `PlaceCategoryAccess`, `PlaceWrite` (`buildPlaceWrite`, `resolvePlaceCategory`: a suggestion key creates or reuses the trip owner's category).

## Trip itinerary (spec 150)

Use cases `GetTripItineraryUseCase` (full and `summary`), `CreateItineraryItemUseCase`, `UpdateItineraryItemUseCase` (edit and move), `DeleteItineraryItemUseCase`, `ReorderItineraryDayUseCase`, `SetItineraryDayUseCase`; every write runs inside `ITripItineraryRepository.withTripLock` (one transaction holding `SELECT ... FOR UPDATE` of the trip row) and rewrites the positions of the touched day(s) with one statement (`setOrder`). `UpdateTripUseCase` takes `shiftItinerary` and hands `shiftItineraryDays` to `ITripRepository.update`, which shifts items and day settings inside its transaction (two passes through a far offset). `ListTripPlacesUseCase` adds `scheduledOn`.

## Booking attachments (spec 152)

`PrepareBookingAttachmentUseCase` (access, magic-byte type, image processing, storage writes; returns the keys and metadata), `CommitBookingAttachmentUseCase` (inside `withUploadLock`: trip row lock + `pg_advisory_xact_lock` of the owner's files, then the booking limit, the quota and the insert; the API deletes the keys when it fails), `GetBookingAttachmentsUseCase` (signed thumbnails), `RenameBookingAttachmentUseCase`, `ReorderBookingAttachmentsUseCase`, `DeleteBookingAttachmentUseCase` (returns the keys), `SignAttachmentLinkUseCase`, `GetAttachmentFileUseCase` (JWT access or HMAC, then the row, then the stream), `CountBookingAttachmentsUseCase`, `GetTripFileBytesByOwnerUseCase`, `RemoveOrphanFilesUseCase`, `SweepTripAttachmentFilesUseCase` and `TriggerTripAttachmentSweepUseCase` (background run after account and family deletion). `DeleteTripBookingUseCase` and `DeleteTripUseCase` return `{ storageKeys }` collected inside their transaction. The signed URL carries `uid` (the signing user) because the HMAC covers it.

## Preparation checklist (spec 155)

Use cases in `travel/application/use-case`: `GetTripChecklistUseCase`, `CreateChecklistItemsUseCase`, `UpdateChecklistItemUseCase`, `DeleteChecklistItemUseCase`, `SetChecklistItemDoneUseCase`, `ClearChecklistItemDoneUseCase`, `ApplyChecklistTemplatesUseCase`, `SaveTripChecklistAsTemplateUseCase`, template CRUD (`List|Get|Create|Update|DeleteChecklistTemplate`), `GetHomeChecklistCountsUseCase` (ONE grouped read for the Home) and `DeleteChecklistTemplatesByOwnerUseCase` (family delete, account purge `travel-checklist`, after the trips). Writes go through `loadWritableTrip` (`ChecklistAccess`: archived family 422, `CANCELLED` 422, `DONE` writable) and the count + insert run inside `ITripChecklistRepository.withTripLock` (trip row `FOR UPDATE`), so nothing is written when the batch exceeds 200.

## Packing list (spec 156)

Use cases in `travel/application/use-case`: `GetTripPackingUseCase`, `CreatePackingItemsUseCase`, `UpdatePackingItemUseCase`, `DeletePackingItemUseCase`, `SetPackingItemPackedUseCase`, `ClearPackingItemPackedUseCase`, `UnpackTripItemsUseCase`, `RenamePackingCategoryUseCase`, `ApplyPackingTemplatesUseCase`, `ListPackingTemplatesUseCase`, `GetPackingTemplateUseCase`, `CreatePackingTemplateUseCase`, `UpdatePackingTemplateUseCase`, `DeletePackingTemplateUseCase`, `SaveTripPackingAsTemplateUseCase`, `DeletePackingTemplatesByOwnerUseCase` (family delete and account purge, module `travel-packing`, after the trips). Services `PackingAccess` (re-exports the 155 `loadWritableTrip`/`canWriteTrip`; `assertQuantity`, `assertTraveler`, `packingLimitRefusal`) and `PackingTemplateAccess`; dto `application/dto/Packing.ts`. Writes load the trip through `loadWritableTrip` (archived family and CANCELLED 422); creates and applies run under `withTripLock` with the 300 limit counted on the batch. `RecordActivityUseCase` keeps a batch `UPDATE` as an update when there is no single "before" item (category rename).

## Travel push reminders (spec 157)

Travel use cases: `FindTripNoticeDataUseCase` (trips + MEMBER travelers + bookings + open checklist items for a page of users, 3 queries), `FindTripReminderUsersUseCase` (the users the reminder step looks at, 1 query), `GetTripNoticeSettingsUseCase`, `SetTripNoticesMutedUseCase`, `CheckTripBudgetNoticesUseCase` (decides the OK < WARNING < OVER crossing per user and stores the last notified state; `ConvertMemberTravelersToGuestsUseCase` also deletes the leaver's `trip_budget_notice_states` of the family). Notification use cases: `CreateReminderNoticesUseCase` (one `REMINDER` notice per new dedupe key, pushed at once), `FindNotificationUsersUseCase` (preferences + family switches of given users). In `src/api`: `TravelNoticeCollector` (an `INoticeCollector`; summary mode builds status/booking/preparation lines, urgent mode builds the day-expenses and budget notices, only in the urgent step so a crossing is never consumed twice) and `TravelReminderSource` (`INotificationReminderSource`: candidate users, then the planned reminders with the user's time zone and quiet hours) are provided by `TravelAPIModule` and used by `NotificationTickService`. `CollectRequest` gains `userIds`, `mode` and `localMinutes`; `NotificationItemInput.userIds` limits an item to listed users (`filterItemsForUser`).

## Travel weather (spec 158)

Use cases `GetTripWeatherUseCase` (reads by key, ≤ 3 provider locations per request, stale/unavailable instead of errors), `ResolveDestinationGeoUseCase` (never throws; PENDING stays PENDING on failure), `SearchDestinationCitiesUseCase`, `SetDestinationCityUseCase` (`MANUAL`), `GetStoredTripWeatherLinesUseCase` (Home and eve summary, stored ≤ 24 h, ONE query), `CleanupTripWeatherUseCase` (daily 04:30 `TripWeatherCleanupJob`). Shared helpers in `application/service/WeatherData` (`resolveGeocode`, `resolveDestinations`, `loadWeatherData`).

## Travel split (spec 159)

Travel use cases (the API passes the finance targets in, modules never import each other): `GetTripSplitUseCase`, `SetTripSplitSettingsUseCase`, `SetTripSplitGroupsUseCase`, `SetTripShareUseCase` (target must be in the finance targets, `blocked` ids answer `SHARE_TARGET_NOT_ALLOWED`, `SHARE_SPLIT_CONFLICT`, prunes orphan shares first), `DeleteTripShareUseCase`, `BulkTripSharesUseCase` (selection up to 200 or `filter: UNDECIDED`; targets that cannot take the change are skipped), `Create|Update|Delete|GetGuestExpenseUseCase` (payer must be a GUEST, BRL or the trip currency, rate and BRL amount computed by the API, 500 per trip), `ApplyDefaultTripShareUseCase` (called after a link or a finance create with `tripId`: `TripLinkService.applyDefaultShare`, `TripExpenseService.link`), `RedistributeTravelerSharesUseCase` (the trip PATCH answers `409 TRAVELER_HAS_SHARES` until `redistributeShares: true`). The context helpers are in `application/service/TripSplitContext`. Finance: `GetTripShareTargetsUseCase` + pure `TripShareTargets` (plan / series / split / single targets in BRL, `blocked` ids, `missingRate`).

## Travel settlements (spec 160)

- Travel use cases: `ResolveTripSettlementUseCase` (writable trip, split enabled, both sides as people, finance mode allowed, currency BRL or the trip's; `SETTLEMENT_SAME_GROUP`, `SETTLEMENT_TRAVELER_INVALID`, `SETTLEMENT_FINANCE_NOT_ALLOWED`, `SPLIT_NOT_ENABLED`), `CreateTripSettlementUseCase` (limit 500, `SETTLEMENT_LIMIT`), `UpdateTripSettlementUseCase`, `DeleteTripSettlementUseCase`, `GetTripSettlementUseCase` (`write` flag), `ListTripSettlementsUseCase` (keyset pages of 50), `WaiveTripDebtUseCase` (one WAIVED settlement per creditor), `ReleaseTripSettlementRowsUseCase` (rows to clean when a trip is deleted), `FindSettlementByTransactionUseCase`; `GetTripSplitUseCase` also returns the `settlement` view (balances after settlements, suggestion, settled flags) and `RedistributeTravelerSharesUseCase` counts `settlementCount` (a traveler on a settlement blocks the removal even when confirmed).
- Finance use cases (settlement rows, all inside the caller's transaction): `CreateSettlementRowUseCase`, `LinkSettlementRowUseCase` (pure `SettlementLinkRules`, `422 SETTLEMENT_LINK_INVALID { reason }`), `UpdateSettlementRowUseCase`, `ReleaseSettlementRowUseCase`, `DeleteSettlementRowUseCase`, `FindSettlementLinkCandidatesUseCase` (±30 days, 50), `FindSettlementRowsUseCase`.
- The API (`TripSettlementService`) aggregates both in the transaction opened by `@RecordsActivity`; the edit state machine is the pure `SettlementRowPlan` (`planRowSteps`).

## Travel savings goal (spec 161)

- Travel use cases: `GetTripSavingsGoalUseCase` (goal + `readOnly` for an archived family, CANCELLED or DONE trip), `SetTripSavingsGoalUseCase` (the API passes `sourceInfo` = owner/archived of each chosen account and asset and `hasBudget`; `SAVINGS_*` codes), `DeleteTripSavingsGoalUseCase`, `SetTripSavingsTransferUseCase` (the API passes what finance says about the series), `ClearTripSavingsTransferUseCase`, `FindTripSavingsGoalsUseCase` (Home batch), `PreviewTripSavingsMoveUseCase`; the shared write rule is `ensureGoalWritable`.
- Finance: `GetAccountsSavingsValuesUseCase` (balance of past days = paid ledger minus the paid rows after the day, ONE grouped read each for the rows and the inflows), `GetTripPaidExpenseUseCase` (paid trip expense per cutoff, same rules as `TripTotals`, ONE batched rate read), `GetTransferSeriesUseCase`. Investment: `GetAssetValuesAtUseCase` (`valueAssetAt` for assets x dates plus the BUY gross of a period, every data set read once; with no date and no period it only returns owner and status). The BUY contributions are folded into this one use case instead of a separate `GetAssetContributionsUseCase`.
- The API (`TripSavingsGoalService`) aggregates them and calls the pure `computeTripSavingsPlan`; the figures of the Home goals are read per goal (at most two).

- **Spec 162:** travel use cases `GetTripCurrency`, `MarkTripWallet`, `UnmarkTripWallet`, `SetTripWalletOpeningRate`, `SetTripCurrencyPlan`, `DeleteTripCurrencyPlan`, `AssertTripWalletWritable`, `FindTripWalletMarks`, `FindTripCurrencyPlans`, `FindActiveFxAlerts`, `MarkFxAlertSent` over `ITripCurrencyRepository` (the API passes the facts of the account it read in finance); finance `GetTripPurchasesUseCase` (the trip transfers that leave or enter given accounts, ONE read) and the optional `wallet` input of `FindTripRows`, `GetTripBudgetRows`, `GetTripsDetailRows` and `GetTripPaidExpense`. `TripWalletValuationService` (`src/api/travel`) is the single aggregator of the wallet figures (marks → readable accounts → trip transfers → balances → opening rate): a trip without currency costs no query, without marks one.
- **Spec 163:** finance `ConfirmEstimatedAmountsUseCase` (validates every item, answers all failures together), `GetTripEstimatedGroupsUseCase`, `FindTripUnpaidRowsUseCase`, `GetTripIofPaidUseCase`, `FindEstimatedInvoiceNoticesUseCase` over `IFinanceTripClosingRepository`; travel `GetTripClosingBaseUseCase`, `SetTripWalletLeftoverKeptUseCase`, `SetTripClosingPreferenceUseCase`, `SyncTripClosedUseCase` (`closed_at` follows DONE + nothing pending, estimates of every owner).

## Finance inbox (spec 165)

- Finance use cases: `GetInboxItemsUseCase` and `GetInboxCountUseCase` (narrow the accessible owners by `ownerIds`; without ids archived families are skipped, an explicit id still reads them), `DiscardInboxItemUseCase` / `RestoreInboxItemUseCase` (404 missing/unreadable, 422 archived family via `ensureOwnerWritable`, 409 `INBOX_ITEM_NOT_OPEN` / `INBOX_ITEM_NOT_DISCARDED`; discard stores `discardedAmount` = amount of the item and `discardedBy`/`discardedAt`; restore clears them), `CleanupInboxUseCase` (30-day retention, returns deleted count), `GetInboxVersionsUseCase` (inbox versions per owner for the ETag). DTO schemas in `application/dto/Inbox.ts`; all registered in `FinanceModule` with `FinanceInboxRepository`/`FinanceInboxDatasource` and the inbox-version pair.
- `CreateTransactionUseCase` accepts optional `inboxItemId`/`recordedBy`: it reads the item through `IFinanceInboxRepository`, answers 404 when missing/unreadable and 422 for an archived family, then passes `inboxItemId`/`recordedBy` to the repository so `FinanceTransactionDatasource.create` marks it `RECORDED` in the same `$transaction` (row locked `FOR UPDATE`; missing or not `OPEN` → 409 `INBOX_ITEM_NOT_OPEN` before the transaction row is created).
- API: `InboxController`/`InboxService` (`GET /finance/inbox`, `GET /finance/inbox/count`, `POST /finance/inbox/:id/discard|restore`), `toInboxItemOutput` maps the `InboxItem` shape; discard/restore are decorated with `@RecordsActivity` (`UPDATE INBOX_ITEM`). `TransactionService.create` passes `inboxItemId`/`recordedBy` and, when `inboxItemId` is present, reads the `INBOX_ITEM` snapshot before the create, the user name, and records the `UPDATE INBOX_ITEM` (`OPEN -> RECORDED`) entry through `RecordActivityUseCase` inside the ambient transaction opened by the route's `@RecordsActivity` (same toggle as `TRANSACTION`). `GET` routes use `@InboxEtag()`.
- Purge: `FinanceOwnerDataDatasource.deleteAllByOwner` deletes inbox items, reinvestment settings and inbox versions (`PURGED_MODELS.finance`); `FamilyService.delete` calls `DeleteFinanceDataByOwnerUseCase` after deleting the family (inbox items/settings do not block the family delete).

### Monthly reinvestment (spec 165)

- Finance use cases (`application/dto/Reinvestment.ts`, registered in `FinanceModule`): `FindReinvestmentSettingsUseCase` (stored settings or undefined; the sync port uses it to short-circuit when off), `GetReinvestmentSettingsUseCase` (owner readable else 403; returns settings defaults + `preview { month, receivedCents, amountCents: ceil50(received), missingFxCount }` through `IReinvestmentTotalsSource`, zero without a source), `SetReinvestmentSettingsUseCase` (403 unreadable, 422 archived family `ensureOwnerWritable`, validates the active EXPENSE category of the owner and the active account of the owner (`INVALID_CATEGORY`/`INVALID_ACCOUNT`), upserts, returns the view plus `becameEnabled`), `SyncReinvestmentUseCase` (`{ owner, ownerId, month, totalCents, missingFxCount, locale }`): locks the settings row FOR UPDATE and reads the month's REINVESTMENT items in ONE raw statement (`findReinvestmentForSync`), no row/disabled → no-op, desired = `reinvestmentAmount(total, sum RECORDED amounts)`; `<= 0` deletes the OPEN item; updates the OPEN item (amount, missingFxCount, description with top-up suffix when recorded > 0, category/account from settings); otherwise a DISCARDED item blocks while desired `<=` its `discarded_amount`, else creates the OPEN EXPENSE item (date last day, month first day, BRL, `REINVESTMENT`, description in the locale). Automatic write: no activity; never touches RECORDED items (FR 16).
- Investment: `GetReinvestmentTotalsUseCase` (`{ owner, ownerId, months }`): one grouped query `findReceivedIncomeGroups` (received incomes of the owner's assets, by day/currency/amount + count) + one batched `GetFxRatesOnOrBeforeUseCase` read for non-BRL groups; missing rate skips the group and adds its count to `missingFxCount`; BRL straight, foreign via `convertToBrl`.
- Port `ReinvestmentSyncService` (`src/api/finance/v1/reinvestment-sync.service.ts`, bound as `REINVESTMENT_SYNC` in `ReinvestmentModule`): settings off → ONE read and stop; else locale (actor user, else USER owner, else `pt-BR`) via `GetNotificationLocaleUseCase`, totals once for all months, then `SyncReinvestmentUseCase` per month. Investment datasources call it inside their transaction (`runInTransaction`): `IncomeDatasource.writeIncome`/`deleteIncome` (old and new months when a received income moves; unmark; amount edit), `IncomeSeriesDatasource.createSeries` (backfilled received), `deleteSeries`, `splitSeries`/`materialize` (received occurrences), `updateSeries`/`endSeries` (planned only, no call), `InvestmentDatasource.deleteAsset` and `updateAsset` owner change. Query cost on an income write: off 1 query; enabled 5 (settings check, locale, grouped totals, locked settings+month items, item write) + 1 FX read when a foreign income exists; a rejected/blocked month writes nothing.
- API: `ReinvestmentSettingsController`/`ReinvestmentSettingsService` (`src/api/investment/v1/`) resolves the owner (optional `ownerId`, personal by default, 403 unreadable), uses the São Paulo month, and wraps PUT in `Database.runInTransaction`: set, then when `becameEnabled` resolve the actor locale and call `SyncReinvestmentUseCase` with the preview totals. `InvestmentReinvestmentTotalsSource` (`src/api/finance/v1/`) binds finance's totals port to `GetReinvestmentTotalsUseCase`.
